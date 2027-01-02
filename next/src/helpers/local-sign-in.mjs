// A host on the machine itself. The Discord sign-in returns to a deployed address and never to one
// of these, so a local build signs in with the admin token.
export const isLocalHost = (hostname) =>
  ['localhost', '127.0.0.1', '::1', '[::1]'].includes(hostname) || hostname.endsWith('.localhost');
