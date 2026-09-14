import type { Dataset, Event } from "./domain";
export const local = import.meta.env.VITE_LOCAL_API === "true";
export async function loadData(): Promise<Dataset> {
  if (!local) {
    const r = await fetch(`${import.meta.env.BASE_URL}data/demo.json`);
    if (!r.ok) throw Error("Demo data could not load");
    return r.json();
  }
  const responses = await Promise.all([
    fetch("/api/events?limit=500"),
    fetch("/api/model"),
  ]);
  if (responses.some((r) => !r.ok)) throw Error("Local system is unavailable");
  return {
    events: await responses[0].json(),
    model: await responses[1].json(),
  };
}
export async function markReviewed(id: string, reviewed: boolean) {
  if (local) {
    const r = await fetch(`/api/events/${encodeURIComponent(id)}/review`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reviewed }),
    });
    if (!r.ok) throw Error("Review could not be saved");
  }
}
export function subscribe(
  onEvent: (e: Event) => void,
  onStatus: (s: string) => void,
) {
  let closed = false,
    socket: WebSocket | undefined,
    retry: ReturnType<typeof setTimeout> | undefined;
  const connect = () => {
    onStatus("Connecting");
    socket = new WebSocket(
      `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws/events`,
    );
    socket.onopen = () => {
      onStatus("Connected");
      void loadData()
        .then((d) => d.events.forEach(onEvent))
        .catch(() => onStatus("History unavailable"));
    };
    socket.onmessage = (msg) => {
      try {
        const data = JSON.parse(msg.data);
        if (data.event) onEvent(data.event);
      } catch {
        onStatus("Invalid notification");
      }
    };
    socket.onclose = () => {
      if (!closed) {
        onStatus("Reconnecting");
        retry = setTimeout(connect, 3000);
      }
    };
    socket.onerror = () => socket?.close();
  };
  connect();
  return () => {
    closed = true;
    clearTimeout(retry);
    socket?.close();
  };
}
