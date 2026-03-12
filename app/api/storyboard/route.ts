/**
 * POST /api/storyboard
 * 
 * 스토리보드만 생성 (영상 생성 없이)
 * 비용: ~$0.01 (Claude API만 호출)
 * 용도: 프리뷰, 스토리보드 확인 후 영상 생성 결정
 */

import { NextRequest, NextResponse } from 'next/server';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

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
        system: `당신은 숏폼 커머스 영상 전문 크리에이티브 디렉터입니다.
상품 정보를 받아 숏폼 영상 스토리보드를 JSON으로 출력합니다.

제약: 영상 15~30초, 9:16, AI 영상 최대 3클립(각 5초), 나머지 motion_image, 편당 $1 이하
비용: kling_2.5_turbo_pro $0.07/초, kling_3.0 $0.10/초, wan_2.2 $0.05/초, flux_pro $0.03/장

훅: 첫 2초 강력한 훅 필수
구조: Hook(0~2초)→Problem(2~7초)→Solution(7~18초)→Result(18~23초)→CTA
3초마다 시각적 변화, 자막 항상 포함

씬 타입: ai_video(model,prompt영어,reference_image,camera_movement), motion_image(source,motion), generated_image(generation_prompt영어)
motion: slow_zoom_in/slow_zoom_out/pan_left/pan_right/float_up/scale_up_center/ken_burns/shake_subtle
text_style: bold_center_white/info_bottom_bar/highlight_keyword/cta_animated/rating_display/split_comparison
transition: cut/fade/wipe_left/wipe_right/zoom_in/dissolve

JSON만 출력. 설명 없이.

출력: {video_id, style, platform_primary, duration_target, estimated_cost, hook_strategy, scenes:[{scene_no,type,duration,timestamp_start,model?,prompt?,reference_image?,camera_movement?,source?,motion?,generation_prompt?,text_overlay,text_style,transition_in}], narration:{engine,voice,full_script,segments:[{scene_no,text,start_time,end_time}]}, bgm:{mood,bpm_range,volume_ratio}, metadata:{title,hashtags,description,thumbnail_scene}}`,
        messages: [
          {
            role: 'user',
            content: `다음 상품의 ${body.videoStyle || 'before_after'} 숏폼 스토리보드를 생성해주세요.

상품명: ${body.productName}
카테고리: ${body.category === 'tech' ? '가전/테크' : '뷰티/화장품'}
특장점: ${(body.keyFeatures || []).join(', ')}
타겟: ${body.targetAudience || '20~35세'}
가격: ${body.priceRange || '미제공'}

스타일: ${body.videoStyle || 'before_after'}
플랫폼: ${body.platform || 'reels'}
길이: ${body.targetDuration || 22}초
사람: ${body.includeHuman ? '포함(손/턱아래만)' : '제품만'}
톤: ${body.toneAndManner || '솔직하고 드라마틱'}

이미지:
${(body.images || []).map((img: any) => `- ${img.key}: ${img.description}`).join('\n')}

첫 2초 훅 매우 강력하게.`,
          },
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

    let storyboard;
    try {
      storyboard = JSON.parse(text);
    } catch {
      const match = text.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
      if (match) storyboard = JSON.parse(match[1]);
      else throw new Error('JSON parsing failed');
    }

    return NextResponse.json({
      success: true,
      storyboard,
      estimatedCost: storyboard.estimated_cost,
    });

  } catch (error) {
    console.error('[Storyboard API] Error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Unknown', success: false },
      { status: 500 }
    );
  }
}
