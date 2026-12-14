/// <reference types="vite/client" />
import type { MuggoApi } from "../../preload";

declare global {
  interface Window {
    mugsy: MuggoApi;
  }
}

export {};
