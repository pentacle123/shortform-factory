'use client';

import { useState, useCallback } from 'react';

// ═══════════════════════════════════════
// Types
// ═══════════════════════════════════════
interface FormData {
  productName: string;
  category: string;
  keyFeatures: string;
  targetAudience: string;
  priceRange: string;
  videoStyle: string;
  platform: string;
  targetDuration: number;
  includeHuman: boolean;
  toneAndManner: string;
}

interface Storyboard {
  video_id: string;
  style: string;
  duration_target: number;
  estimated_cost: number;
  hook_strategy: string;
  scenes: any[];
  narration: any;
  bgm: any;
  metadata: any;
}

// ═══════════════════════════════════════
// Constants
// ═══════════════════════════════════════
const VIDEO_STYLES = [
  { id: 'product_demo', label: '제품 시연/데모', icon: '▶' },
  { id: 'before_after', label: '비포&애프터', icon: '◐' },
  { id: 'review_unboxing', label: '리뷰/언박싱', icon: '◻' },
];

const PLATFORMS = [
  { id: 'reels', label: '인스타 릴스' },
  { id: 'shorts', label: '유튜브 쇼츠' },
];

const TYPE_COLORS: Record<string, string> = {
  ai_video: '#8b5cf6',
  motion_image: '#06b6d4',
  generated_image: '#f59e0b',
};

const TYPE_LABELS: Record<string, string> = {
  ai_video: 'AI VIDEO',
  motion_image: 'MOTION',
  generated_image: 'AI IMAGE',
};

// ═══════════════════════════════════════
// Main Component
// ═══════════════════════════════════════
export default function Home() {
  const [form, setForm] = useState<FormData>({
    productName: '',
    category: 'beauty',
    keyFeatures: '',
    targetAudience: '',
    priceRange: '',
    videoStyle: 'before_after',
    platform: 'reels',
    targetDuration: 22,
    includeHuman: false,
    toneAndManner: '솔직하고 드라마틱',
  });

  const [tab, setTab] = useState<'input' | 'storyboard' | 'output'>('input');
  const [loading, setLoading] = useState(false);
  const [storyboard, setStoryboard] = useState<Storyboard | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [stage, setStage] = useState('');
  const [progress, setProgress] = useState(0);
  const [activeScene, setActiveScene] = useState(0);

  // ── 스토리보드 생성 (Claude만 호출, ~$0.01) ──
  const handleGenerateStoryboard = useCallback(async () => {
    if (!form.productName) {
      setError('상품명을 입력해주세요.');
      return;
    }
    setLoading(true);
    setError(null);
    setStage('스토리보드 생성 중...');
    setProgress(20);

    try {
      const res = await fetch('/api/storyboard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          keyFeatures: form.keyFeatures.split(',').map(s => s.trim()).filter(Boolean),
          images: [
            { key: 'image_1', description: '제품 정면 이미지' },
            { key: 'image_2', description: '제품 텍스처/디테일' },
          ],
        }),
      });

      const data = await res.json();
      if (!data.success) throw new Error(data.error);

      setStoryboard(data.storyboard);
      setTab('storyboard');
      setProgress(100);
      setStage('스토리보드 완성!');
    } catch (err) {
      setError(err instanceof Error ? err.message : '스토리보드 생성 실패');
    } finally {
      setLoading(false);
    }
  }, [form]);

  // ── 전체 영상 생성 (fal.ai + Creatomate, ~$0.80) ──
  const handleGenerateVideo = useCallback(async () => {
    if (!storyboard) return;
    setLoading(true);
    setError(null);
    setStage('영상 생성 시작...');
    setProgress(10);

    try {
      // 시뮬레이션 진행 표시 (실제로는 서버에서 처리)
      const stages = [
        { p: 30, msg: 'AI 영상 클립 생성 중 (2~4분 소요)...' },
        { p: 65, msg: '에셋 생성 완료, 나레이션 생성 중...' },
        { p: 85, msg: 'Creatomate에서 영상 합성 중...' },
      ];
      
      let stageIdx = 0;
      const interval = setInterval(() => {
        if (stageIdx < stages.length) {
          setProgress(stages[stageIdx].p);
          setStage(stages[stageIdx].msg);
          stageIdx++;
        }
      }, 30000);

      const res = await fetch('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          keyFeatures: form.keyFeatures.split(',').map(s => s.trim()).filter(Boolean),
          images: [
            { key: 'image_1', description: '멀티어댑터 제품 정면 이미지 (화이트, 콤팩트 디자인)', url: 'https://meliens.com/web/product/big/202603/a4e5f0f728a06f2db95dfe6d1c5cb57c.jpg' },
            { key: 'image_2', description: '멀티어댑터 사용 장면 / 상세 이미지', url: 'https://meliens.com/web/product/extra/big/202512/86fd8cee21f58ac36b556ef5eabf7cad.jpg' },
          ],
        }),
      });

      clearInterval(interval);
      const data = await res.json();
      if (!data.success) throw new Error(data.error);

      setVideoUrl(data.videoUrl);
      setTab('output');
      setProgress(100);
      setStage(`완료! 총 비용: $${data.totalCost?.toFixed(2)}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : '영상 생성 실패');
    } finally {
      setLoading(false);
    }
  }, [form, storyboard]);

  // ═══════════════════════════════════════
  // Render
  // ═══════════════════════════════════════
  return (
    <div style={{ minHeight: '100vh', background: '#08081a', color: '#e2e8f0' }}>
      {/* Header */}
      <header style={{ padding: '16px 28px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid #1a1a2e' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ width: 34, height: 34, background: 'linear-gradient(135deg, #6366f1, #a855f7)', borderRadius: 9, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 17, fontWeight: 700, color: '#fff' }}>S</div>
          <div>
            <div style={{ fontSize: 15, fontWeight: 700, color: '#e2e8f0', letterSpacing: '-0.02em' }}>ShortForm Factory</div>
            <div style={{ fontSize: 10, color: '#64748b', fontFamily: 'monospace' }}>AI Commerce Video Engine</div>
          </div>
        </div>
        <div style={{ padding: '5px 12px', background: '#0f172a', borderRadius: 7, fontSize: 11, color: '#94a3b8', border: '1px solid #1e293b', fontFamily: 'monospace' }}>
          Budget: <span style={{ color: '#22c55e', fontWeight: 600 }}>$1.00</span>/video
        </div>
      </header>

      <main style={{ maxWidth: 1100, margin: '0 auto', padding: '20px 24px' }}>
        {/* Tabs */}
        <div style={{ display: 'flex', gap: 2, marginBottom: 20, background: '#0f172a', borderRadius: 9, padding: 3, width: 'fit-content' }}>
          {(['input', 'storyboard', 'output'] as const).map(t => (
            <button key={t} onClick={() => setTab(t)} style={{
              padding: '7px 18px', borderRadius: 7, border: 'none',
              background: tab === t ? '#1e293b' : 'transparent',
              color: tab === t ? '#e2e8f0' : '#475569',
              fontSize: 13, fontWeight: 600, cursor: 'pointer',
            }}>
              {t === 'input' ? '상품 입력' : t === 'storyboard' ? '스토리보드' : '최종 출력'}
              {t === 'storyboard' && storyboard && <span style={{ marginLeft: 5, width: 6, height: 6, borderRadius: '50%', background: '#22c55e', display: 'inline-block' }} />}
            </button>
          ))}
        </div>

        {/* Error display */}
        {error && (
          <div style={{ padding: '12px 16px', background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)', borderRadius: 10, marginBottom: 16, fontSize: 13, color: '#fca5a5' }}>
            {error}
            <button onClick={() => setError(null)} style={{ float: 'right', background: 'none', border: 'none', color: '#fca5a5', cursor: 'pointer' }}>✕</button>
          </div>
        )}

        {/* Progress bar */}
        {loading && (
          <div style={{ marginBottom: 20, background: '#0a0a1a', borderRadius: 10, padding: 16, border: '1px solid #1a1a2e' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
              <span style={{ fontSize: 12, color: '#94a3b8' }}>{stage}</span>
              <span style={{ fontSize: 12, color: '#64748b', fontFamily: 'monospace' }}>{progress}%</span>
            </div>
            <div style={{ background: '#1e293b', borderRadius: 6, height: 5, overflow: 'hidden' }}>
              <div style={{ width: `${progress}%`, height: '100%', background: 'linear-gradient(90deg, #6366f1, #a855f7)', borderRadius: 6, transition: 'width 0.5s' }} />
            </div>
          </div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: tab === 'storyboard' && storyboard ? '1fr 340px' : '1fr', gap: 20 }}>
          {/* ── TAB: INPUT ── */}
          {tab === 'input' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
              <Card title="상품 정보">
                <Field label="상품명">
                  <input value={form.productName} onChange={e => setForm({ ...form, productName: e.target.value })}
                    placeholder="예: 글로우랩 비타민C 브라이트닝 세럼 30ml"
                    style={inputStyle} />
                </Field>
                <Field label="카테고리">
                  <div style={{ display: 'flex', gap: 8 }}>
                    {[{ id: 'beauty', label: '뷰티/화장품' }, { id: 'tech', label: '가전/테크' }].map(c => (
                      <Chip key={c.id} selected={form.category === c.id} onClick={() => setForm({ ...form, category: c.id })}>{c.label}</Chip>
                    ))}
                  </div>
                </Field>
                <Field label="핵심 특장점 (콤마 구분)">
                  <textarea value={form.keyFeatures} onChange={e => setForm({ ...form, keyFeatures: e.target.value })}
                    placeholder="순수 비타민C 15%, 7일 톤업, 저자극 테스트 완료"
                    rows={2} style={{ ...inputStyle, resize: 'vertical' }} />
                </Field>
                <Field label="타겟 고객">
                  <input value={form.targetAudience} onChange={e => setForm({ ...form, targetAudience: e.target.value })}
                    placeholder="20~35세 여성, 피부 칙칙함 고민" style={inputStyle} />
                </Field>
              </Card>

              <Card title="영상 설정">
                <Field label="영상 스타일">
                  <div style={{ display: 'flex', gap: 8 }}>
                    {VIDEO_STYLES.map(s => (
                      <Chip key={s.id} selected={form.videoStyle === s.id} onClick={() => setForm({ ...form, videoStyle: s.id })}>
                        {s.icon} {s.label}
                      </Chip>
                    ))}
                  </div>
                </Field>
                <Field label="플랫폼">
                  <div style={{ display: 'flex', gap: 8 }}>
                    {PLATFORMS.map(p => (
                      <Chip key={p.id} selected={form.platform === p.id} onClick={() => setForm({ ...form, platform: p.id })}>{p.label}</Chip>
                    ))}
                  </div>
                </Field>
                <Field label={`목표 길이: ${form.targetDuration}초`}>
                  <div style={{ display: 'flex', gap: 8 }}>
                    {[15, 20, 22, 25, 30].map(d => (
                      <Chip key={d} selected={form.targetDuration === d} onClick={() => setForm({ ...form, targetDuration: d })}>{d}s</Chip>
                    ))}
                  </div>
                </Field>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 0' }}>
                  <span style={{ fontSize: 13, fontWeight: 600, color: '#94a3b8' }}>사람 등장</span>
                  <button onClick={() => setForm({ ...form, includeHuman: !form.includeHuman })} style={{
                    width: 44, height: 24, borderRadius: 12, border: 'none', cursor: 'pointer',
                    background: form.includeHuman ? '#6366f1' : '#1e293b', position: 'relative',
                  }}>
                    <div style={{ width: 18, height: 18, borderRadius: '50%', background: '#fff', position: 'absolute', top: 3, left: form.includeHuman ? 23 : 3, transition: 'left 0.2s' }} />
                  </button>
                </div>
              </Card>

              <button onClick={handleGenerateStoryboard} disabled={loading} style={{
                width: '100%', padding: '14px', borderRadius: 11, border: 'none',
                background: loading ? '#1e293b' : 'linear-gradient(135deg, #6366f1, #a855f7)',
                color: loading ? '#475569' : '#fff', fontSize: 15, fontWeight: 700, cursor: loading ? 'not-allowed' : 'pointer',
                boxShadow: loading ? 'none' : '0 4px 20px rgba(99,102,241,0.3)',
              }}>
                {loading ? '생성 중...' : '⚡ 스토리보드 생성 (~$0.01)'}
              </button>
            </div>
          )}

          {/* ── TAB: STORYBOARD ── */}
          {tab === 'storyboard' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              {!storyboard ? (
                <Card title=""><p style={{ color: '#475569', textAlign: 'center', padding: 40 }}>상품 입력 탭에서 스토리보드를 먼저 생성해주세요</p></Card>
              ) : (
                <>
                  {/* Hook strategy */}
                  <div style={{ background: '#0f172a', borderRadius: 10, padding: 14, borderLeft: '3px solid #f59e0b' }}>
                    <div style={{ fontSize: 10, color: '#f59e0b', fontWeight: 700, textTransform: 'uppercase', marginBottom: 4 }}>훅 전략</div>
                    <div style={{ fontSize: 13, color: '#e2e8f0' }}>{storyboard.hook_strategy}</div>
                  </div>

                  {/* Scene list */}
                  <Card title="씬 구성">
                    {(storyboard.scenes ?? []).map((scene: any, i: number) => (
                      <div key={i} style={{
                        background: '#0f172a', borderRadius: 8, padding: '10px 14px', marginBottom: 6,
                        display: 'flex', alignItems: 'center', gap: 10,
                        borderLeft: `3px solid ${TYPE_COLORS[scene.type] || '#64748b'}`,
                        cursor: 'pointer', opacity: activeScene === i ? 1 : 0.7,
                      }} onClick={() => setActiveScene(i)}>
                        <div style={{ width: 24, height: 24, borderRadius: '50%', background: '#1e293b', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 700, color: '#94a3b8', flexShrink: 0 }}>{scene.scene_no}</div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 1 }}>
                            <span style={{ fontSize: 10, fontWeight: 700, color: TYPE_COLORS[scene.type], fontFamily: 'monospace' }}>{TYPE_LABELS[scene.type]}</span>
                            {scene.model && <span style={{ fontSize: 9, color: '#475569' }}>{scene.model}</span>}
                          </div>
                          <div style={{ fontSize: 11, color: '#94a3b8', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {scene.text_overlay || scene.prompt?.substring(0, 70) || scene.motion}
                          </div>
                        </div>
                        <div style={{ fontSize: 11, color: '#64748b', fontFamily: 'monospace', flexShrink: 0 }}>{scene.duration}s</div>
                      </div>
                    ))}
                  </Card>

                  {/* Narration */}
                  {storyboard.narration?.full_script && (
                    <div style={{ background: '#0f172a', borderRadius: 10, padding: 14 }}>
                      <div style={{ fontSize: 10, color: '#22c55e', fontWeight: 700, textTransform: 'uppercase', marginBottom: 6 }}>나레이션</div>
                      <div style={{ fontSize: 12, color: '#cbd5e1', lineHeight: 1.7 }}>{storyboard.narration.full_script}</div>
                    </div>
                  )}

                  {/* Metadata */}
                  {storyboard.metadata && (
                    <div style={{ background: '#0f172a', borderRadius: 10, padding: 14 }}>
                      <div style={{ fontSize: 13, color: '#e2e8f0', fontWeight: 600, marginBottom: 4 }}>{storyboard.metadata.title ?? ''}</div>
                      <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                        {storyboard.metadata.hashtags?.map((tag: string, i: number) => (
                          <span key={i} style={{ padding: '2px 7px', background: 'rgba(99,102,241,0.1)', borderRadius: 4, fontSize: 10, color: '#818cf8' }}>{tag}</span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Cost summary & generate button */}
                  <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                    <div style={{ flex: 1, padding: '10px 14px', background: '#0f172a', borderRadius: 8, fontSize: 12 }}>
                      예상 비용: <span style={{ color: (storyboard.estimated_cost ?? 0) <= 1 ? '#22c55e' : '#ef4444', fontWeight: 700 }}>${(storyboard.estimated_cost ?? 0).toFixed(2)}</span>
                      <span style={{ color: '#475569', marginLeft: 8 }}>{storyboard.duration_target ?? 0}초</span>
                    </div>
                    <button onClick={handleGenerateVideo} disabled={loading} style={{
                      padding: '10px 20px', borderRadius: 8, border: 'none',
                      background: loading ? '#1e293b' : '#22c55e',
                      color: loading ? '#475569' : '#000', fontSize: 13, fontWeight: 700, cursor: loading ? 'not-allowed' : 'pointer',
                      whiteSpace: 'nowrap',
                    }}>
                      {loading ? '생성 중...' : '🎬 영상 생성 (~$0.80)'}
                    </button>
                  </div>
                </>
              )}
            </div>
          )}

          {/* ── TAB: OUTPUT ── */}
          {tab === 'output' && (
            <Card title="">
              <div style={{ textAlign: 'center', padding: 30 }}>
                {videoUrl ? (
                  <>
                    <div style={{ fontSize: 42, marginBottom: 12 }}>✅</div>
                    <h2 style={{ fontSize: 20, fontWeight: 700, marginBottom: 6 }}>영상 생성 완료!</h2>
                    <p style={{ fontSize: 13, color: '#94a3b8', marginBottom: 20 }}>{storyboard?.metadata?.title}</p>
                    <div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginBottom: 20 }}>
                      <Stat label="비용" value={`$${(storyboard?.estimated_cost ?? 0).toFixed(2)}`} />
                      <Stat label="길이" value={`${storyboard?.duration_target ?? 0}초`} />
                    </div>
                    <a href={videoUrl} target="_blank" rel="noopener noreferrer" style={{
                      display: 'inline-block', padding: '11px 22px', borderRadius: 9, border: 'none',
                      background: 'linear-gradient(135deg, #6366f1, #a855f7)', color: '#fff',
                      fontSize: 14, fontWeight: 700, textDecoration: 'none',
                    }}>
                      📥 영상 다운로드
                    </a>
                  </>
                ) : (
                  <>
                    <div style={{ fontSize: 42, marginBottom: 12, opacity: 0.3 }}>🎬</div>
                    <p style={{ fontSize: 13, color: '#475569' }}>스토리보드 탭에서 "영상 생성" 버튼을 눌러주세요</p>
                  </>
                )}
              </div>
            </Card>
          )}

          {/* ── Storyboard preview sidebar ── */}
          {tab === 'storyboard' && storyboard && (
            <div>
              <StoryboardPreview storyboard={storyboard} activeScene={activeScene} onSceneClick={setActiveScene} />
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

// ═══════════════════════════════════════
// Sub-components
// ═══════════════════════════════════════
function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div style={{ background: '#0a0a1a', borderRadius: 14, padding: 20, border: '1px solid #1a1a2e' }}>
      {title && <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 16, color: '#e2e8f0' }}>{title}</h2>}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>{children}</div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#94a3b8', marginBottom: 6, textTransform: 'uppercase', letterSpacing: '0.04em' }}>{label}</label>
      {children}
    </div>
  );
}

function Chip({ children, selected, onClick }: { children: React.ReactNode; selected: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick} style={{
      padding: '7px 14px', borderRadius: 8,
      border: selected ? '1.5px solid #6366f1' : '1px solid #1e293b',
      background: selected ? 'rgba(99,102,241,0.12)' : '#0f172a',
      color: selected ? '#a5b4fc' : '#64748b',
      cursor: 'pointer', fontSize: 12, fontWeight: 600, whiteSpace: 'nowrap',
    }}>
      {children}
    </button>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ padding: '7px 14px', background: '#0f172a', borderRadius: 7, fontSize: 12 }}>
      <span style={{ color: '#64748b' }}>{label} </span>
      <span style={{ color: '#e2e8f0', fontWeight: 700 }}>{value}</span>
    </div>
  );
}

function StoryboardPreview({ storyboard, activeScene, onSceneClick }: { storyboard: Storyboard; activeScene: number; onSceneClick: (i: number) => void }) {
  const scene = storyboard.scenes[activeScene];
  if (!scene) return null;

  return (
    <div style={{ background: '#0a0a1a', borderRadius: 14, overflow: 'hidden', border: '1px solid #1a1a2e', position: 'sticky', top: 20 }}>
      {/* Preview */}
      <div style={{ aspectRatio: '9/16', maxHeight: 420, background: '#000', display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative' }}>
        <div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(ellipse at center, #1a1a3e 0%, #000 70%)' }} />
        <div style={{ position: 'relative', zIndex: 1, textAlign: 'center', padding: 20 }}>
          <span style={{ padding: '3px 8px', background: TYPE_COLORS[scene.type], borderRadius: 5, fontSize: 9, fontWeight: 700, color: '#fff', letterSpacing: '0.08em' }}>{TYPE_LABELS[scene.type]}</span>
          {scene.text_overlay && (
            <div style={{ marginTop: 16, fontSize: scene.text_style === 'bold_center_white' ? 20 : 14, fontWeight: 800, color: '#fff', textShadow: '0 2px 8px rgba(0,0,0,0.8)', lineHeight: 1.4 }}>
              {scene.text_overlay}
            </div>
          )}
          {scene.prompt && (
            <div style={{ marginTop: 10, fontSize: 10, color: '#a5b4fc', lineHeight: 1.4, maxWidth: 220, margin: '10px auto 0', opacity: 0.7 }}>
              {scene.prompt.substring(0, 100)}...
            </div>
          )}
          {scene.motion && <div style={{ marginTop: 8, fontSize: 10, color: '#67e8f9', fontFamily: 'monospace', opacity: 0.6 }}>motion: {scene.motion}</div>}
        </div>
        <div style={{ position: 'absolute', top: 8, left: 10, background: 'rgba(0,0,0,0.6)', borderRadius: 6, padding: '3px 8px', fontSize: 10, fontWeight: 700, color: '#e2e8f0' }}>
          {scene.scene_no}/{storyboard.scenes.length}
        </div>
        <div style={{ position: 'absolute', top: 8, right: 10, background: 'rgba(0,0,0,0.6)', borderRadius: 6, padding: '3px 8px', fontSize: 10, color: '#94a3b8', fontFamily: 'monospace' }}>
          {scene.duration}s
        </div>
      </div>

      {/* Timeline */}
      <div style={{ padding: '10px 12px', background: '#050510' }}>
        <div style={{ display: 'flex', gap: 2 }}>
          {(storyboard.scenes ?? []).map((s: any, i: number) => (
            <button key={i} onClick={() => onSceneClick(i)} style={{
              flex: s.duration / (storyboard.duration_target || 1), height: 28, borderRadius: 5, cursor: 'pointer',
              border: activeScene === i ? '2px solid #fff' : '1px solid transparent',
              background: `${TYPE_COLORS[s.type]}${activeScene === i ? '' : '40'}`,
              fontSize: 8, fontWeight: 600, color: activeScene === i ? '#fff' : '#94a3b8',
              display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
            }}>
              {s.duration >= 4 ? `${s.duration}s` : ''}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

const inputStyle: React.CSSProperties = {
  width: '100%', padding: '10px 14px', borderRadius: 8,
  background: '#0f172a', border: '1px solid #1e293b', color: '#e2e8f0',
  fontSize: 13, outline: 'none', fontFamily: 'inherit',
};
