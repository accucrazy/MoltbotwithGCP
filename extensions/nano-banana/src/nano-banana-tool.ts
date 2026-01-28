import { Type } from "@sinclair/typebox";
import { GoogleGenerativeAI } from "@google/generative-ai";
import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";

import type { ClawdbotPluginApi } from "../../../src/plugins/types.js";

// Nano Banana model IDs
const NANO_BANANA_FLASH = "gemini-2.0-flash-exp-image-generation"; // Fast, efficient
const NANO_BANANA_PRO = "gemini-2.0-flash-exp-image-generation"; // Higher quality (use same for now, adjust when Pro available)

type ImageGenerationResult = {
  success: boolean;
  imagePath?: string;
  mimeType?: string;
  description?: string;
  error?: string;
};

function getApiKey(): string {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) {
    throw new Error("GEMINI_API_KEY environment variable is required for Nano Banana image generation");
  }
  return key;
}

function getOutputDir(): string {
  const baseDir = process.env.CLAWDBOT_MEDIA_DIR || "/tmp/clawdbot/media";
  return baseDir;
}

async function ensureOutputDir(): Promise<string> {
  const dir = getOutputDir();
  await fs.mkdir(dir, { recursive: true });
  return dir;
}

async function saveImage(base64Data: string, mimeType: string): Promise<string> {
  const outputDir = await ensureOutputDir();
  const ext = mimeType === "image/png" ? "png" : "jpg";
  const filename = `nano-banana-${Date.now()}-${crypto.randomBytes(4).toString("hex")}.${ext}`;
  const filepath = path.join(outputDir, filename);
  
  const buffer = Buffer.from(base64Data, "base64");
  await fs.writeFile(filepath, buffer);
  
  return filepath;
}

async function loadImageAsBase64(imagePath: string): Promise<{ data: string; mimeType: string }> {
  const buffer = await fs.readFile(imagePath);
  const base64 = buffer.toString("base64");
  
  // Detect mime type from extension
  const ext = path.extname(imagePath).toLowerCase();
  let mimeType = "image/jpeg";
  if (ext === ".png") mimeType = "image/png";
  else if (ext === ".gif") mimeType = "image/gif";
  else if (ext === ".webp") mimeType = "image/webp";
  
  return { data: base64, mimeType };
}

/**
 * Generate an image from text prompt using Nano Banana (Gemini Image models)
 */
async function generateImage(params: {
  prompt: string;
  model?: string;
  aspectRatio?: string;
}): Promise<ImageGenerationResult> {
  const apiKey = getApiKey();
  const genAI = new GoogleGenerativeAI(apiKey);
  
  const modelId = params.model === "pro" ? NANO_BANANA_PRO : NANO_BANANA_FLASH;
  
  const model = genAI.getGenerativeModel({
    model: modelId,
    generationConfig: {
      // @ts-expect-error - responseModalities is valid for image generation models
      responseModalities: ["TEXT", "IMAGE"],
    },
  });

  try {
    const result = await model.generateContent(params.prompt);
    const response = result.response;
    
    let imagePath: string | undefined;
    let description: string | undefined;
    let mimeType: string | undefined;
    
    for (const part of response.candidates?.[0]?.content?.parts ?? []) {
      if ("text" in part && part.text) {
        description = part.text;
      }
      if ("inlineData" in part && part.inlineData) {
        const { data, mimeType: mime } = part.inlineData;
        if (data && mime?.startsWith("image/")) {
          imagePath = await saveImage(data, mime);
          mimeType = mime;
        }
      }
    }
    
    if (!imagePath) {
      return {
        success: false,
        error: "No image was generated. The model may have declined the request.",
        description,
      };
    }
    
    return {
      success: true,
      imagePath,
      mimeType,
      description,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      success: false,
      error: `Image generation failed: ${message}`,
    };
  }
}

/**
 * Edit an image using text prompt and source image
 */
async function editImage(params: {
  prompt: string;
  imagePath: string;
  model?: string;
}): Promise<ImageGenerationResult> {
  const apiKey = getApiKey();
  const genAI = new GoogleGenerativeAI(apiKey);
  
  const modelId = params.model === "pro" ? NANO_BANANA_PRO : NANO_BANANA_FLASH;
  
  const model = genAI.getGenerativeModel({
    model: modelId,
    generationConfig: {
      // @ts-expect-error - responseModalities is valid for image generation models
      responseModalities: ["TEXT", "IMAGE"],
    },
  });

  try {
    // Load the source image
    const { data: imageData, mimeType: sourceMime } = await loadImageAsBase64(params.imagePath);
    
    const result = await model.generateContent([
      params.prompt,
      {
        inlineData: {
          data: imageData,
          mimeType: sourceMime,
        },
      },
    ]);
    
    const response = result.response;
    
    let imagePath: string | undefined;
    let description: string | undefined;
    let mimeType: string | undefined;
    
    for (const part of response.candidates?.[0]?.content?.parts ?? []) {
      if ("text" in part && part.text) {
        description = part.text;
      }
      if ("inlineData" in part && part.inlineData) {
        const { data, mimeType: mime } = part.inlineData;
        if (data && mime?.startsWith("image/")) {
          imagePath = await saveImage(data, mime);
          mimeType = mime;
        }
      }
    }
    
    if (!imagePath) {
      return {
        success: false,
        error: "No edited image was generated. The model may have declined the request.",
        description,
      };
    }
    
    return {
      success: true,
      imagePath,
      mimeType,
      description,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      success: false,
      error: `Image editing failed: ${message}`,
    };
  }
}

export function createNanoBananaGenerateTool(_api: ClawdbotPluginApi) {
  return {
    name: "nano_banana_generate",
    description: `Generate images from text prompts using Google's Nano Banana (Gemini Image models).

Use this tool when the user asks to:
- Create, generate, or draw an image
- Make a picture, illustration, or artwork
- Visualize something as an image

The generated image will be saved and its path returned. You can then share it using the message tool.

Model selection:
- "flash" (default): Fast, efficient generation (gemini-2.5-flash-image)
- "pro": Higher quality, better text rendering (gemini-3-pro-image-preview)`,
    parameters: Type.Object({
      prompt: Type.String({
        description: "Detailed description of the image to generate. Be specific about style, composition, colors, and subjects.",
      }),
      model: Type.Optional(
        Type.Unsafe<"flash" | "pro">({
          type: "string",
          enum: ["flash", "pro"],
          description: "Model to use: 'flash' for speed, 'pro' for quality. Defaults to 'flash'.",
        })
      ),
    }),
    async execute(_id: string, params: Record<string, unknown>) {
      const prompt = String(params.prompt || "").trim();
      if (!prompt) {
        throw new Error("prompt is required");
      }
      
      const model = params.model === "pro" ? "pro" : "flash";
      
      const result = await generateImage({ prompt, model });
      
      if (!result.success) {
        return {
          content: [{ type: "text", text: `❌ ${result.error}` }],
          details: result,
        };
      }
      
      const responseText = [
        `✅ Image generated successfully!`,
        `📁 Path: ${result.imagePath}`,
        result.description ? `📝 Description: ${result.description}` : null,
        ``,
        `To share this image, use the message tool with media/path set to: ${result.imagePath}`,
      ].filter(Boolean).join("\n");
      
      return {
        content: [{ type: "text", text: responseText }],
        details: result,
      };
    },
  };
}

export function createNanoBananaEditTool(_api: ClawdbotPluginApi) {
  return {
    name: "nano_banana_edit",
    description: `Edit images using text prompts with Google's Nano Banana (Gemini Image models).

Use this tool when the user asks to:
- Edit, modify, or change an existing image
- Add or remove elements from an image
- Change the style, colors, or composition of an image
- Enhance or transform an image

Provide the source image path and a description of the desired changes.

Model selection:
- "flash" (default): Fast editing
- "pro": Better for complex edits and text rendering`,
    parameters: Type.Object({
      prompt: Type.String({
        description: "Description of the changes to make to the image. Be specific about what to add, remove, or modify.",
      }),
      imagePath: Type.String({
        description: "Path to the source image to edit.",
      }),
      model: Type.Optional(
        Type.Unsafe<"flash" | "pro">({
          type: "string",
          enum: ["flash", "pro"],
          description: "Model to use: 'flash' for speed, 'pro' for quality. Defaults to 'flash'.",
        })
      ),
    }),
    async execute(_id: string, params: Record<string, unknown>) {
      const prompt = String(params.prompt || "").trim();
      const imagePath = String(params.imagePath || "").trim();
      
      if (!prompt) {
        throw new Error("prompt is required");
      }
      if (!imagePath) {
        throw new Error("imagePath is required");
      }
      
      const model = params.model === "pro" ? "pro" : "flash";
      
      const result = await editImage({ prompt, imagePath, model });
      
      if (!result.success) {
        return {
          content: [{ type: "text", text: `❌ ${result.error}` }],
          details: result,
        };
      }
      
      const responseText = [
        `✅ Image edited successfully!`,
        `📁 Path: ${result.imagePath}`,
        result.description ? `📝 Description: ${result.description}` : null,
        ``,
        `To share this image, use the message tool with media/path set to: ${result.imagePath}`,
      ].filter(Boolean).join("\n");
      
      return {
        content: [{ type: "text", text: responseText }],
        details: result,
      };
    },
  };
}

