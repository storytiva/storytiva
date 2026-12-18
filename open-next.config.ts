import { defineCloudflareConfig } from "@opennextjs/cloudflare";

// No incremental cache: every page reads the author's own data on request.
export default defineCloudflareConfig({});
