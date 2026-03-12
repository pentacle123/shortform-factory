/**
 * POST /api/generate
 * 
 * 전체 영상 생성 파이프라인 실행
 * 프론트엔드에서 상품 정보를 보내면 최종 영상 URL을 반환합니다.
 */

import { NextRequest, NextResponse } from 'next/server';
import { runPipeline, type ProductInput } from '@/lib/pipeline-v2';

export const maxDuration = 300; // Vercel Pro: 5분 타임아웃 (무료는 60초)

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    // 입력 검증
    if (!body.productName || !body.images?.length) {
      return NextResponse.json(
        { error: '상품명과 이미지가 필요합니다.' },
        { status: 400 }
      );
    }

    // ProductInput 구성
    const input: ProductInput = {
      productName: body.productName,
      category: body.category || 'beauty',
      keyFeatures: body.keyFeatures || [],
      targetAudience: body.targetAudience || '20~35세',
      priceRange: body.priceRange,
      videoStyle: body.videoStyle || 'before_after',
      platform: body.platform || 'reels',
      targetDuration: body.targetDuration || 22,
      includeHuman: body.includeHuman ?? false,
      narrationStyle: body.narrationStyle || 'mixed',
      toneAndManner: body.toneAndManner,
      images: body.images,
    };

    // 파이프라인 실행
    const result = await runPipeline(input);

    // 안전한 JSON 직렬화
    let responseBody: Record<string, any>;
    try {
      responseBody = {
        success: true,
        videoUrl: result.videoUrl,
        storyboard: result.storyboard,
        totalCost: result.totalCost,
        generationTimeMs: result.generationTimeMs,
        metadata: result.storyboard?.metadata ?? null,
      };
      // 직렬화 검증
      JSON.stringify(responseBody);
    } catch (serializeError) {
      console.error('[API] Response serialization error:', serializeError);
      responseBody = {
        success: true,
        videoUrl: result.videoUrl,
        totalCost: result.totalCost,
        generationTimeMs: result.generationTimeMs,
        metadata: null,
        storyboard: null,
        warning: 'Storyboard data could not be serialized',
      };
    }

    return NextResponse.json(responseBody);

  } catch (error) {
    console.error('[API] Pipeline error:', error);
    let errorMessage: string;
    try {
      errorMessage = error instanceof Error ? error.message : String(error);
    } catch {
      errorMessage = 'Unknown error';
    }
    return NextResponse.json(
      { error: errorMessage, success: false },
      { status: 500 }
    );
  }
}
