// Only platform-managed, workspace-specific URLs; no shared fallback across agencies.
export function docusealAccess(workspaceId, env = process.env) {
  const unavailable = {provider:'docuseal', edition:'open-source', configured:false, automatic:false};
  let endpoints;
  try { endpoints=JSON.parse(env.TRAVELPRO_DOCUSEAL_WORKSPACES || '{}'); } catch { return unavailable; }
  if (!endpoints || Array.isArray(endpoints) || typeof endpoints!=='object' || !Object.hasOwn(endpoints,workspaceId)) return unavailable;
  const value=endpoints[workspaceId];
  if(typeof value!=='string')return unavailable;
  try {
    const url=new URL(value);
    const local=env.NODE_ENV!=='production' && ['127.0.0.1','localhost','[::1]'].includes(url.hostname);
    if((url.protocol!=='https:' && !(local && url.protocol==='http:')) || url.username || url.password || url.search || url.hash || url.pathname!=='/')return unavailable;
    return {...unavailable,configured:true,url:url.origin};
  } catch { return unavailable; }
}
