import { cutCloth, toWire, type Order } from "./cut";

const port = self as unknown as { onmessage: (e: MessageEvent<Order & { key: string }>) => void; postMessage(m: unknown, move: Transferable[]): void };
port.onmessage = ({ data }) => {
  const w = toWire(cutCloth(data));
  port.postMessage({ key: data.key, ...w }, [w.index.buffer, ...w.attrs.map((a) => a.array.buffer)] as Transferable[]);
};
