// Shared studio configuration and access policy; not an authentication implementation.
const studios = Object.freeze({
  lotus: Object.freeze({ assistant: 'LOTUS Lily', apps: Object.freeze(['ia','culture','habitat','protection','match']) }),
  kis: Object.freeze({ assistant: 'KIS Buddy', apps: Object.freeze(['social','pulse','life','uni','flash','kif','talk','york']) })
});
export const providers = Object.freeze(['apple','google']);
export const features = Object.freeze(['verified','super-bouclier','feedback']);
export function getStudio(id) {
  if (!Object.hasOwn(studios,id)) throw new Error('unknown_studio');
  return studios[id];
}
export function isProviderAllowed(provider) { return providers.includes(provider); }
// Call only with a server-verified session; never trust client-provided claims.
export function canAccessApp(session, studio, app) {
  if (!Object.hasOwn(studios,studio)) return false;
  return Boolean(session && typeof session.subject === 'string' && session.subject.trim() && session.studio === studio && studios[studio].apps.includes(app));
}
