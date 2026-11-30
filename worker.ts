import { onRequest } from './functions/api/[[route]].ts';

type ApiEnv = Parameters<typeof onRequest>[0]['env'];

interface Env extends ApiEnv {
  ASSETS: {
    fetch(request: Request): Promise<Response>;
  };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (pathname === '/api' || pathname.startsWith('/api/')) {
      return onRequest({ request, env });
    }

    return env.ASSETS.fetch(request);
  },
};
