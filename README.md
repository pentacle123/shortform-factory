# ShortForm Factory 🎬

AI-Powered Commerce Short-Form Video Engine

상품 이미지 + 텍스트만 입력하면 릴스/쇼츠 수준의 숏폼 영상을 자동 생산합니다.

## Architecture

```
[상품 정보] → [Claude 크리에이티브 디렉터] → [스토리보드 JSON]
                                                    │
                          ┌─────────────────────────┼──────────────┐
                          ▼                         ▼              ▼
                     [fal.ai]                 [OpenAI TTS]    [BGM Select]
                  AI Video/Image               나레이션          음악
                          │                         │              │
                          └─────────────────────────┼──────────────┘
                                                    ▼
                                             [Creatomate]
                                          최종 영상 합성 → MP4
```

## Setup

```bash
npm install
cp .env.example .env.local  # Fill in API keys
npm run dev
```

## Environment Variables

- `ANTHROPIC_API_KEY` - Claude API (스토리보드 생성)
- `FAL_KEY` - fal.ai (AI 영상/이미지 생성)
- `CREATOMATE_API_KEY` - Creatomate (영상 합성)
- `OPENAI_API_KEY` - OpenAI TTS (나레이션, optional)
