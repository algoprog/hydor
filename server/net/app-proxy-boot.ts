// Imported by the server's entry right after env-compat, before anything makes a request: the proxy the server's own
// environment names (~/.config/hydor.env, or the shell it was started from) takes the app's own requests (app-proxy.ts).
import { installAppProxy } from './app-proxy.ts';

installAppProxy();
