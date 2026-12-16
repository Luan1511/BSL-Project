// Storage keys are no longer accepted by an unauthenticated signing endpoint.
export async function GET() {
  return new Response('Use the authenticated device/image endpoint', { status: 410 });
}
