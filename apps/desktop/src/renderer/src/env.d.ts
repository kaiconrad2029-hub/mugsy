/// <reference types="vite/client" />
import type { MugsyApi } from "../../preload";

declare global {
  interface Window {
    mugsy: MugsyApi;
  }
}

export {};
