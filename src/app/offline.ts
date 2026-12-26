"use client";
import { useSyncExternalStore } from "react";
import type { DataVersion } from "@/server/offline";

// The page side of public/sw.js. The worker keeps the copy; this file asks
// for updates and tells the components what to show.
type Running = Pick<DataVersion, "version" | "build" | "revision">;
type State = {
  /** The browser permits a copy: HTTPS, and a production build. */
  available: boolean;
  /** The user wants a copy on this device. */
  wanted: boolean;
  /** The server does not answer. */
  offline: boolean;
  /** A newer copy is ready. It shows after a reload. */
  changed: boolean;
};
type Answer = Partial<Running> & {
  state: "current" | "changed" | "offline" | "cleared";
};
const initial: State = {
  available: false,
  wanted: true,
  offline: false,
  changed: false,
};
let state = initial;
const listeners = new Set<() => void>();
function set(patch: Partial<State>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}
export function useOffline() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    () => state,
    () => initial,
  );
}

const choice = "bg-stats:offline";
function wanted() {
  try {
    return window.localStorage.getItem(choice) !== "off";
  } catch {
    return true;
  }
}
function choose(on: boolean) {
  try {
    if (on) window.localStorage.removeItem(choice);
    else window.localStorage.setItem(choice, "off");
  } catch {
    // Storage can be off. The choice then ends with the page.
  }
  set({ wanted: on });
}

async function ask(message: object) {
  const worker = (await navigator.serviceWorker.ready).active;
  return new Promise<Answer>((done) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = (event) => done(event.data);
    worker?.postMessage(message, [port2]);
  });
}

/** The version that this page shows. */
let running: Running | undefined;
/** A save from this page explains the next new version. */
let own = false;
async function sync() {
  if (!state.available || !state.wanted || !running) return;
  const mine = own;
  const answer = await ask({ type: "sync", version: running.version });
  if (!state.wanted) return;
  if (answer.state === "offline") return set({ offline: true });
  set({ offline: false });
  if (mine && answer.version) own = false;
  if (answer.state === "current") {
    if (answer.version) set({ changed: false });
  } else if (
    mine &&
    answer.version &&
    answer.build === running.build &&
    answer.revision === running.revision
  )
    running = { ...running, version: answer.version };
  else set({ changed: true });
}

let delay: number | undefined;
/** Call this after each save, so that the copy has the change too. */
export function ownChange() {
  own = true;
  window.clearTimeout(delay);
  delay = window.setTimeout(() => void sync(), 1500);
}

async function register() {
  await navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" });
  // The browser then does not delete the copy of an installed app.
  if (window.matchMedia("(display-mode: standalone)").matches)
    void navigator.storage?.persist?.().catch(() => false);
  await sync();
}

/** Starts the checks: now, and each time that the user returns to the app. */
export function startOffline(version: Running | undefined) {
  if (process.env.NODE_ENV !== "production" || !navigator.serviceWorker) return;
  running = version;
  set({ available: true, wanted: wanted() });
  if (state.wanted) void register().catch(() => set({ available: false }));
  const check = () => {
    if (document.visibilityState === "visible") void sync();
  };
  const lost = () => state.wanted && set({ offline: true });
  const timer = window.setInterval(() => state.offline && check(), 30000);
  document.addEventListener("visibilitychange", check);
  window.addEventListener("online", check);
  window.addEventListener("offline", lost);
  return () => {
    window.clearInterval(timer);
    document.removeEventListener("visibilitychange", check);
    window.removeEventListener("online", check);
    window.removeEventListener("offline", lost);
  };
}

export async function removeOffline() {
  choose(false);
  await ask({ type: "clear" });
  await (await navigator.serviceWorker.getRegistration())?.unregister();
  set({ offline: false, changed: false });
}
export async function keepOffline() {
  choose(true);
  await register();
}
