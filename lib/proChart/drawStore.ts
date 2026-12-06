// مخزن ترسیم‌ها با تاریخچه‌ی برگشت/تکرار (خالص؛ بدون DOM). کلاینت با useSyncExternalStore می‌خونه.
import type { Drawing } from "@/lib/marketData/types";
import { MAX_DRAWINGS } from "./layoutInput";

const HISTORY_MAX = 100;

export class DrawingStore {
  items: Drawing[] = [];
  selectedId: string | null = null;
  hideAll = false;
  private undoStack: Drawing[][] = [];
  private redoStack: Drawing[][] = [];
  private txBase: Drawing[] | null = null;
  private listeners = new Set<() => void>();
  private version = 0;
  /** با هر تغییر ماندگار صدا زده می‌شه (برای ذخیره) */
  onPersist?: (items: Drawing[]) => void;

  subscribe = (fn: () => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; };
  getVersion = () => this.version;
  private emit(persist = false) {
    this.version++;
    this.listeners.forEach((l) => l());
    if (persist) this.onPersist?.(this.items);
  }

  get canUndo() { return this.undoStack.length > 0; }
  get canRedo() { return this.redoStack.length > 0; }
  get(id: string | null) { return id ? this.items.find((d) => d.id === id) ?? null : null; }

  /** جایگزینی کامل (بارگذاری از ذخیره)؛ تاریخچه پاک می‌شه */
  load(items: Drawing[]) {
    this.items = items;
    this.undoStack = []; this.redoStack = []; this.txBase = null;
    if (!items.some((d) => d.id === this.selectedId)) this.selectedId = null;
    this.emit();
  }

  private push(next: Drawing[]) {
    this.undoStack.push(this.items);
    if (this.undoStack.length > HISTORY_MAX) this.undoStack.shift();
    this.redoStack = [];
    this.items = next;
  }

  commit(next: Drawing[]) {
    if (next === this.items) return;
    this.push(next.slice(0, MAX_DRAWINGS));
    if (!next.some((d) => d.id === this.selectedId)) this.selectedId = null;
    this.emit(true);
  }

  /** تراکنش کشیدن: live بدون تاریخچه، end یک مرحله‌ی تاریخچه می‌سازه */
  beginTx() { if (!this.txBase) this.txBase = this.items; }
  /** حین کشیدن: فقط items عوض می‌شه، بدون emit؛ رندر ایمپراتیو (canvas) خودش schedule می‌کنه و React تا endTx دست‌نخورده می‌مونه */
  live(next: Drawing[]) { this.items = next; }
  endTx() {
    const base = this.txBase;
    this.txBase = null;
    if (base && base !== this.items) {
      this.undoStack.push(base);
      if (this.undoStack.length > HISTORY_MAX) this.undoStack.shift();
      this.redoStack = [];
      this.emit(true);
    }
  }
  cancelTx() { if (this.txBase) { this.items = this.txBase; this.txBase = null; this.emit(); } }

  add(d: Drawing) { this.commit([...this.items, d]); this.select(d.id); }
  update(id: string, patch: Partial<Drawing> | ((d: Drawing) => Drawing)) {
    this.commit(this.items.map((d) => (d.id === id ? (typeof patch === "function" ? patch(d) : { ...d, ...patch }) : d)));
  }
  remove(id: string) { this.commit(this.items.filter((d) => d.id !== id)); }
  clear() { if (this.items.length) this.commit([]); }
  clone(id: string, newId: string, dTime: number, dPrice: number) {
    const d = this.get(id);
    if (!d || this.items.length >= MAX_DRAWINGS) return;
    const c: Drawing = { ...d, id: newId, locked: false, points: d.points.map((p) => ({ time: p.time + dTime, price: p.price + dPrice })), style: { ...d.style } };
    this.commit([...this.items, c]);
    this.select(newId);
  }
  select(id: string | null) { if (this.selectedId !== id) { this.selectedId = id; this.emit(); } }
  setHideAll(v: boolean) { this.hideAll = v; if (v) this.selectedId = null; this.emit(); }

  undo() {
    const prev = this.undoStack.pop();
    if (!prev) return;
    this.redoStack.push(this.items);
    this.items = prev;
    if (!prev.some((d) => d.id === this.selectedId)) this.selectedId = null;
    this.emit(true);
  }
  redo() {
    const nx = this.redoStack.pop();
    if (!nx) return;
    this.undoStack.push(this.items);
    this.items = nx;
    if (!nx.some((d) => d.id === this.selectedId)) this.selectedId = null;
    this.emit(true);
  }
}

let seq = 0;
export function newDrawingId(): string {
  seq += 1;
  return `d_${Date.now().toString(36)}_${seq}_${Math.random().toString(36).slice(2, 6)}`;
}
