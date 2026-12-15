/**
 * 경량 벡터 렌더링 전환:
 * 흰 배경 런타임 누끼 이미지나 검은 배경 합성 PNG를 사용하지 않고
 * 고해상도 Canvas 2D 벡터 그래픽으로 즉시 초기화합니다.
 */
export async function preloadAllAssets(): Promise<void> {
  return Promise.resolve();
}
