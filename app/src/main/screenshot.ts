import { nativeImage, screen, type BrowserWindow, type NativeImage } from "electron";

/**
 * Bild des Spiels im Fenster. Session-Fenster (Tabs/Layouts) zeigen das
 * Spiel in BrowserViews ueber der Fenster-Huelle; `win.webContents
 * .capturePage()` erfasst nur die Huelle (Tab-Leiste + leere Flaeche).
 * Daher: sichtbare Views einzeln aufnehmen und an ihren Positionen zu
 * einem Bild zusammensetzen (ohne Tab-Leiste). Fenster ohne Views
 * (Instanz-Fenster) wie bisher direkt aufnehmen.
 */
export async function captureGameImage(target: BrowserWindow): Promise<NativeImage> {
    const content = target.getContentBounds();
    const views = typeof target.getBrowserViews === "function" ? target.getBrowserViews() : [];
    const visible = views
        .map((view) => ({ view, b: view.getBounds() }))
        .filter(({ view, b }) =>
            !view.webContents.isDestroyed()
            && b.width > 1 && b.height > 1
            && b.x < content.width && b.y < content.height
            && b.x + b.width > 0 && b.y + b.height > 0);
    if (visible.length === 0) return target.webContents.capturePage();
    if (visible.length === 1) return visible[0].view.webContents.capturePage();

    // Mehrere Views (Split-Layout): Vereinigungsrechteck, geclippt aufs Fenster.
    const left = Math.max(0, Math.min(...visible.map(({ b }) => b.x)));
    const top = Math.max(0, Math.min(...visible.map(({ b }) => b.y)));
    const right = Math.min(content.width, Math.max(...visible.map(({ b }) => b.x + b.width)));
    const bottom = Math.min(content.height, Math.max(...visible.map(({ b }) => b.y + b.height)));
    const sf = screen.getDisplayMatching(target.getBounds())?.scaleFactor ?? 1;
    const outW = Math.max(1, Math.round((right - left) * sf));
    const outH = Math.max(1, Math.round((bottom - top) * sf));
    // BGRA-Leinwand, schwarz und deckend (Luecken zwischen Zellen).
    const canvas = Buffer.alloc(outW * outH * 4);
    for (let i = 3; i < canvas.length; i += 4) canvas[i] = 255;

    for (const { view, b } of visible) {
        const shot = await view.webContents.capturePage();
        const w = Math.max(1, Math.round(b.width * sf));
        const h = Math.max(1, Math.round(b.height * sf));
        // Immer auf exakte Pixelgroesse bringen: das Ergebnis hat genau
        // eine 1x-Darstellung mit w*h Pixeln (HiDPI-sicher).
        const bmp = shot.resize({ width: w, height: h, quality: "best" }).toBitmap(); // BGRA
        if (bmp.length < w * h * 4) continue;
        const dx = Math.round((b.x - left) * sf);
        const dy = Math.round((b.y - top) * sf);
        for (let y = 0; y < h; y++) {
            const ty = dy + y;
            if (ty < 0 || ty >= outH) continue;
            const x0 = Math.max(0, -dx);
            const x1 = Math.min(w, outW - dx);
            if (x1 <= x0) continue;
            bmp.copy(canvas, (ty * outW + dx + x0) * 4, (y * w + x0) * 4, (y * w + x1) * 4);
        }
    }
    // scaleFactor 1: Pixel 1:1 behandeln, damit toPNG() die volle Aufloesung schreibt.
    return nativeImage.createFromBitmap(canvas, { width: outW, height: outH, scaleFactor: 1 });
}
