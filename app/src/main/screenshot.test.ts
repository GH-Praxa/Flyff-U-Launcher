import { describe, it, expect, vi, beforeEach } from "vitest";

let scaleFactor = 1;
vi.mock("electron", () => ({
    screen: { getDisplayMatching: () => ({ scaleFactor }) },
    nativeImage: {
        createFromBitmap: (buf: Buffer, opts: { width: number; height: number }) => ({ kind: "composite", buf, ...opts }),
    },
}));

import { captureGameImage } from "./screenshot";

type Rect = { x: number; y: number; width: number; height: number };
type BGRA = [number, number, number, number];

/** Fake-Capture: resize() liefert eine einfarbige Bitmap in der gewuenschten Groesse. */
function solidShot(color: BGRA, tag: string) {
    return {
        tag,
        resize: ({ width, height }: { width: number; height: number }) => ({
            toBitmap: () => {
                const b = Buffer.alloc(width * height * 4);
                for (let i = 0; i < b.length; i += 4) b.set(color, i);
                return b;
            },
        }),
    };
}

function fakeView(bounds: Rect, color: BGRA, tag: string) {
    return {
        getBounds: () => bounds,
        webContents: { isDestroyed: () => false, capturePage: vi.fn(async () => solidShot(color, tag)) },
    };
}

function fakeWindow(views: ReturnType<typeof fakeView>[], content = { width: 400, height: 300 }) {
    return {
        getContentBounds: () => ({ x: 0, y: 0, ...content }),
        getBounds: () => ({ x: 0, y: 0, ...content }),
        getBrowserViews: () => views,
        webContents: { capturePage: vi.fn(async () => ({ tag: "shell" })) },
    } as unknown as Electron.BrowserWindow;
}

const GREEN: BGRA = [0, 255, 0, 255];
const BLUE: BGRA = [255, 0, 0, 255];

function pixel(img: { buf: Buffer; width: number }, x: number, y: number): number[] {
    const i = (y * img.width + x) * 4;
    return [...img.buf.subarray(i, i + 4)];
}

describe("captureGameImage", () => {
    beforeEach(() => { scaleFactor = 1; });

    it("nimmt Fenster ohne Views (Instanz-Fenster) direkt auf", async () => {
        const win = fakeWindow([]);
        const img = await captureGameImage(win) as unknown as { tag: string };
        expect(img.tag).toBe("shell");
    });

    it("nimmt bei genau einer sichtbaren View die View statt der Huelle auf", async () => {
        const hidden = fakeView({ x: 0, y: 0, width: 0, height: 0 }, BLUE, "hidden");
        const game = fakeView({ x: 0, y: 40, width: 400, height: 260 }, GREEN, "game");
        const img = await captureGameImage(fakeWindow([hidden, game])) as unknown as { tag: string };
        expect(img.tag).toBe("game");
        expect(hidden.webContents.capturePage).not.toHaveBeenCalled();
    });

    it("setzt Split-Layouts ohne Tab-Leiste zusammen", async () => {
        const left = fakeView({ x: 0, y: 40, width: 200, height: 260 }, GREEN, "l");
        const right = fakeView({ x: 200, y: 40, width: 200, height: 260 }, BLUE, "r");
        const img = await captureGameImage(fakeWindow([left, right])) as unknown as { kind: string; buf: Buffer; width: number; height: number };
        expect(img.kind).toBe("composite");
        expect(img.width).toBe(400);
        expect(img.height).toBe(260); // 300 - 40 px Tab-Leiste
        expect(pixel(img, 10, 10)).toEqual(GREEN);
        expect(pixel(img, 199, 259)).toEqual(GREEN);
        expect(pixel(img, 200, 0)).toEqual(BLUE);
        expect(pixel(img, 399, 259)).toEqual(BLUE);
    });

    it("beruecksichtigt den Skalierungsfaktor (HiDPI) und fuellt Luecken schwarz", async () => {
        scaleFactor = 2;
        const left = fakeView({ x: 0, y: 40, width: 190, height: 260 }, GREEN, "l");
        const right = fakeView({ x: 210, y: 40, width: 190, height: 260 }, BLUE, "r");
        const img = await captureGameImage(fakeWindow([left, right])) as unknown as { buf: Buffer; width: number; height: number };
        expect(img.width).toBe(800);
        expect(img.height).toBe(520);
        expect(pixel(img, 379, 100)).toEqual(GREEN);
        expect(pixel(img, 400, 100)).toEqual([0, 0, 0, 255]); // 20-px-Spalt zwischen den Zellen
        expect(pixel(img, 420, 100)).toEqual(BLUE);
    });

    it("schneidet Views ab, die ueber das Fenster hinausragen", async () => {
        const left = fakeView({ x: 0, y: 40, width: 200, height: 260 }, GREEN, "l");
        const right = fakeView({ x: 200, y: 40, width: 300, height: 300 }, BLUE, "r");
        const img = await captureGameImage(fakeWindow([left, right])) as unknown as { buf: Buffer; width: number; height: number };
        expect(img.width).toBe(400);
        expect(img.height).toBe(260);
        expect(pixel(img, 399, 259)).toEqual(BLUE);
    });
});
