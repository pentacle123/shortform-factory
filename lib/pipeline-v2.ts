/**
 * ShortForm AI Factory — 통합 파이프라인 v2 (Creatomate 버전)
 * 
 * FFmpeg 서버 없이 모든 것을 API 호출만으로 처리합니다:
 * 1. Claude API → 스토리보드 JSON
 * 2. fal.ai API → AI 영상/이미지 에셋
 * 3. OpenAI TTS API → 나레이션 오디오
 * 4. Creatomate API → 최종 영상 합성
 * 
 * 모두 Vercel 서버리스에서 동작 가능!
 */

import { convertToRenderScript, renderWithCreatomate } from './creatomate-converter';

// ══════════════════════════════════════
// 타입 정의
// ══════════════════════════════════════

export interface ProductInput {
  productName: string;
  category: 'beauty' | 'tech';
  keyFeatures: string[];
  targetAudience: string;
  priceRange?: string;
  videoStyle: 'product_demo' | 'before_after' | 'review_unboxing';
  platform: 'reels' | 'shorts';
  targetDuration: number;
  includeHuman: boolean;
  narrationStyle: 'tts_narration' | 'bgm_subtitle_only' | 'mixed';
  toneAndManner?: string;
  images: Array<{ key: string; description: string; url: string }>;
}

export interface PipelineResult {
  videoUrl: string;
  storyboard: any;
  totalCost: number;
  generationTimeMs: number;
}

export interface PipelineProgress {
  stage: 'storyboard' | 'assets' | 'narration' | 'composition' | 'complete' | 'error';
  progress: number;
  message: string;
  cost: number;
}

// ══════════════════════════════════════
// STAGE 1: Claude 스토리보드 생성
// ══════════════════════════════════════

async function generateStoryboard(input: ProductInput): Promise<any> {
  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': process.env.ANTHROPIC_API_KEY!,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 4096,
      system: getSystemPrompt(),
      messages: [
        { role: 'user', content: buildUserMessage(input) },
      ],
    }),
  });

  if (!response.ok) {
    throw new Error(`Claude API error: ${response.status}`);
  }

  const data = await response.json();
  const text = data.content
    .filter((b: any) => b.type === 'text')
    .map((b: any) => b.text)
    .join('');

  // JSON 파싱 (코드블록 내부일 수도 있음)
  try {
    return JSON.parse(text);
  } catch {
    const match = text.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
    if (match) return JSON.parse(match[1]);
    throw new Error('Storyboard JSON parsing failed');
  }
}

// ══════════════════════════════════════
// STAGE 2: fal.ai 에셋 생성
// ══════════════════════════════════════

async function generateAssets(
  scenes: any[],
  inputImages: Record<string, string>
): Promise<Record<number, string>> {
  const assets: Record<number, string> = {};

  // 병렬 처리 (개별 에셋 실패 시에도 나머지 계속 진행)
  const tasks = scenes.map(async (scene: any) => {
    try {
      if (scene.type === 'ai_video') {
        const endpoint = getModelEndpoint(scene.model);
        const result = await callFalAI(endpoint, {
          prompt: scene.prompt,
          image_url: inputImages[scene.reference_image] || Object.values(inputImages)[0],
          duration: String(scene.duration),
          aspect_ratio: '9:16',
        });
        assets[scene.scene_no] = result.video?.url || result.output?.url;

      } else if (scene.type === 'generated_image') {
        const result = await callFalAI('fal-ai/flux-pro/v1.1', {
          prompt: scene.generation_prompt,
          image_size: { width: 1080, height: 1920 },
          num_images: 1,
        });
        assets[scene.scene_no] = result.images?.[0]?.url;

      } else if (scene.type === 'motion_image') {
        assets[scene.scene_no] = inputImages[scene.source] || Object.values(inputImages)[0];
      }
    } catch (err) {
      console.error(`[generateAssets] scene ${scene.scene_no} (${scene.type}) failed:`, err);
      // 실패한 에셋은 폴백 이미지로 대체
      if (scene.type !== 'motion_image') {
        assets[scene.scene_no] = inputImages[scene.reference_image || scene.source] || Object.values(inputImages)[0];
      }
    }
  });

  await Promise.all(tasks);
  return assets;
}

function safeJsonParse(text: string): any {
  const parsed = JSON.parse(text);
  // 배열 응답이면 첫 번째 요소 사용
  return Array.isArray(parsed) ? parsed[0] : parsed;
}

async function callFalAI(endpoint: string, input: any): Promise<any> {
  // 요청 제출
  const submitRes = await fetch(`https://queue.fal.run/${endpoint}`, {
    method: 'POST',
    headers: {
      'Authorization': `Key ${process.env.FAL_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(input),
  });

  if (!submitRes.ok) {
    throw new Error(`fal.ai submit error: ${submitRes.status} - ${await submitRes.text()}`);
  }

  const submitText = await submitRes.text();
  const submitData = safeJsonParse(submitText);

  // request_id 없이 바로 결과가 온 경우 (동기 응답) → 폴링 불필요
  if (!submitData.request_id) {
    if (submitData.video || submitData.images || submitData.output) {
      return submitData;
    }
    throw new Error(`fal.ai: no request_id and no result in response`);
  }

  const { request_id } = submitData;

  // 폴링
  const startTime = Date.now();
  while (Date.now() - startTime < 300000) {
    await new Promise(r => setTimeout(r, 8000));

    const statusRes = await fetch(
      `https://queue.fal.run/${endpoint}/requests/${request_id}/status`,
      { headers: { 'Authorization': `Key ${process.env.FAL_KEY}` } }
    );
    const statusText = await statusRes.text();
    const status = safeJsonParse(statusText);

    if (status.status === 'COMPLETED') {
      const resultRes = await fetch(
        `https://queue.fal.run/${endpoint}/requests/${request_id}`,
        { headers: { 'Authorization': `Key ${process.env.FAL_KEY}` } }
      );
      const resultText = await resultRes.text();
      return safeJsonParse(resultText);
    }

    if (status.status === 'FAILED') {
      throw new Error(`fal.ai generation failed: ${status.error || 'unknown'}`);
    }
  }
  throw new Error('fal.ai timeout');
}

function getModelEndpoint(model: string): string {
  const map: Record<string, string> = {
    'kling_2.5_turbo_pro': 'fal-ai/kling-video/v2.5/turbo/image-to-video',
    'kling_3.0': 'fal-ai/kling-video/v3/pro/image-to-video',
    'hailuo_2.3_pro': 'fal-ai/minimax-video/image-to-video',
    'wan_2.2': 'fal-ai/wan/v2.2/image-to-video',
  };
  return map[model] || map['kling_2.5_turbo_pro'];
}

// ══════════════════════════════════════
// STAGE 3: TTS 나레이션 생성
// ══════════════════════════════════════

async function generateNarration(script: string, voice: string): Promise<string | null> {
  if (!script || !process.env.OPENAI_API_KEY) return null;

  const response = await fetch('https://api.openai.com/v1/audio/speech', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${process.env.OPENAI_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: 'tts-1',
      input: script,
      voice: voice || 'nova',
      response_format: 'mp3',
    }),
  });

  if (!response.ok) return null;

  // 오디오를 임시 URL로 저장 (실제로는 S3/Cloudinary 등에 업로드)
  // 여기서는 base64 data URL로 처리
  const buffer = await response.arrayBuffer();
  const base64 = Buffer.from(buffer).toString('base64');
  return `data:audio/mp3;base64,${base64}`;
}

// ══════════════════════════════════════
// STAGE 4: Creatomate 합성
// ══════════════════════════════════════

async function composeWithCreatomate(
  storyboard: any,
  assets: Record<number, string>,
  narrationUrl: string | null
): Promise<string> {
  const renderScript = convertToRenderScript(
    storyboard,
    assets,
    narrationUrl || undefined,
    undefined  // BGM은 Phase 2에서 추가
  );

  const result = await renderWithCreatomate(
    renderScript,
    process.env.CREATOMATE_API_KEY!
  );

  return result.url;
}

// ══════════════════════════════════════
// 메인 파이프라인
// ══════════════════════════════════════

export async function runPipeline(
  input: ProductInput,
  onProgress?: (p: PipelineProgress) => void
): Promise<PipelineResult> {
  const startTime = Date.now();
  let totalCost = 0;

  const report = (stage: PipelineProgress['stage'], progress: number, message: string) => {
    onProgress?.({ stage, progress, message, cost: totalCost });
  };

  try {
    // ── STAGE 1: 스토리보드 ──
    report('storyboard', 10, '크리에이티브 디렉터가 스토리보드를 설계 중...');
    const storyboard = await generateStoryboard(input);
    totalCost += 0.01;
    report('storyboard', 25, `스토리보드 완성: ${storyboard.scenes.length}씬, 예상비용 $${storyboard.estimated_cost}`);

    // ── STAGE 2: 에셋 생성 ──
    report('assets', 30, 'AI 영상/이미지 생성 중... (2~4분 소요)');
    const inputImages: Record<string, string> = {};
    input.images.forEach(img => { inputImages[img.key] = img.url; });

    const assets = await generateAssets(storyboard.scenes, inputImages);
    // 비용 계산
    storyboard.scenes.forEach((s: any) => {
      if (s.type === 'ai_video') {
        const costPerSec = s.model === 'kling_3.0' ? 0.10 : s.model === 'wan_2.2' ? 0.05 : 0.07;
        totalCost += costPerSec * s.duration;
      } else if (s.type === 'generated_image') {
        totalCost += 0.03;
      }
    });
    report('assets', 65, `에셋 생성 완료: ${Object.keys(assets).length}개`);

    // ── STAGE 3: 나레이션 ──
    report('narration', 70, '나레이션 생성 중...');
    const narrationUrl = await generateNarration(
      storyboard.narration.full_script,
      storyboard.narration.voice
    );
    totalCost += 0.005;
    report('narration', 80, '나레이션 완료');

    // ── STAGE 4: Creatomate 합성 ──
    report('composition', 85, 'Creatomate에서 영상 합성 중...');
    const videoUrl = await composeWithCreatomate(storyboard, assets, narrationUrl);
    totalCost += 0.05;  // Creatomate 크레딧 비용 추정
    report('complete', 100, `완료! 총 비용: $${totalCost.toFixed(2)}`);

    return {
      videoUrl,
      storyboard,
      totalCost,
      generationTimeMs: Date.now() - startTime,
    };

  } catch (error) {
    report('error', 0, `오류: ${error instanceof Error ? error.message : 'Unknown'}`);
    throw error;
  }
}

// ══════════════════════════════════════
// 헬퍼: 시스템 프롬프트 & 사용자 메시지
// ══════════════════════════════════════

function getSystemPrompt(): string {
  // creative-director.ts의 CREATIVE_DIRECTOR_SYSTEM_PROMPT와 동일
  // (길이 관계상 핵심만 포함)
  return `당신은 숏폼 커머스 영상 전문 크리에이티브 디렉터입니다.
상품 정보를 받아 숏폼 영상 스토리보드를 JSON으로 출력합니다.

제약: 영상 15~30초, 9:16, AI 영상 최대 3클립(각 5초), 나머지 motion_image, 편당 $1 이하
비용: kling_2.5_turbo_pro $0.07/초, kling_3.0 $0.10/초, wan_2.2 $0.05/초, flux_pro $0.03/장

훅: 첫 2초 강력한 훅 필수 (문제제기/충격비주얼/궁금증/직관파괴)
구조: Hook(0~2초)→Problem(2~7초)→Solution(7~18초)→Result(18~23초)→CTA
3초마다 시각적 변화, 자막 항상 포함

씬 타입:
- ai_video: model, prompt(영어), reference_image, camera_movement
- motion_image: source, motion(slow_zoom_in/slow_zoom_out/pan_left/pan_right/float_up/scale_up_center/ken_burns/shake_subtle)
- generated_image: generation_prompt(영어)

텍스트 스타일: bold_center_white, info_bottom_bar, highlight_keyword, cta_animated, rating_display, split_comparison
전환: cut, fade, wipe_left, wipe_right, zoom_in, dissolve

사람 등장 시 손/턱아래만. JSON만 출력.

출력 스키마:
{video_id, style, platform_primary, duration_target, estimated_cost, hook_strategy, scenes:[{scene_no, type, duration, timestamp_start, model?, prompt?, reference_image?, camera_movement?, source?, motion?, generation_prompt?, text_overlay, text_style, transition_in}], narration:{engine, voice, full_script, segments:[{scene_no, text, start_time, end_time}]}, bgm:{mood, bpm_range, volume_ratio}, metadata:{title, hashtags, description, thumbnail_scene}}`;
}

function buildUserMessage(input: ProductInput): string {
  return `다음 상품의 ${input.videoStyle} 숏폼 스토리보드를 생성해주세요.

상품명: ${input.productName}
카테고리: ${input.category === 'beauty' ? '뷰티/화장품' : '가전/테크'}
특장점: ${input.keyFeatures.join(', ')}
타겟: ${input.targetAudience}
가격대: ${input.priceRange || '미제공'}

스타일: ${input.videoStyle}
플랫폼: ${input.platform}
길이: ${input.targetDuration}초
사람: ${input.includeHuman ? '포함(손/턱아래만)' : '제품만'}
나레이션: ${input.narrationStyle}
톤: ${input.toneAndManner || '자연스럽고 신뢰감 있는'}

이미지:
${input.images.map(img => `- ${img.key}: ${img.description}`).join('\n')}

첫 2초 훅 매우 강력하게.`;
}
