// Whether Cloudflare Access signs staff in. Set ACCESS_TEAM_DOMAIN and ACCESS_AUD on the admin Worker
// to turn it on; then email-and-password sign-in is switched off, so Access is the only way in.
export const accessEnabled = () => Boolean(process.env.ACCESS_TEAM_DOMAIN && process.env.ACCESS_AUD)

// Ends the Cloudflare Access session as well as the desk's. Without it, signing out of the desk
// would sign the person straight back in on the next page.
export const ACCESS_LOGOUT = '/cdn-cgi/access/logout'
