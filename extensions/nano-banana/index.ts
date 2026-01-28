import type { ClawdbotPluginApi } from "../../src/plugins/types.js";

import { createNanoBananaGenerateTool, createNanoBananaEditTool } from "./src/nano-banana-tool.js";

export default function register(api: ClawdbotPluginApi) {
  // Register image generation tool
  api.registerTool(
    (ctx) => {
      // Allow in both sandboxed and non-sandboxed contexts
      // The tool itself handles API key validation
      return createNanoBananaGenerateTool(api);
    },
    { optional: true },
  );

  // Register image editing tool
  api.registerTool(
    (ctx) => {
      if (ctx.sandboxed) {
        // In sandboxed mode, don't allow file system access for editing
        return null;
      }
      return createNanoBananaEditTool(api);
    },
    { optional: true },
  );

  api.logger?.info?.("[nano-banana] Nano Banana image tools registered");
}

