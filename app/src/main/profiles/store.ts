import { app } from "electron";
import path from "path";
import { generateId } from "../../shared/utils";
import { createFileStore } from "../../shared/fileStore";

export type LaunchMode = "tabs" | "window";
export type OverlaySettings = {
    showExp?: boolean;
    showDeltaExp?: boolean;
    showTotalExp?: boolean;
    showKillsSession?: boolean;
    showKillsLifetime?: boolean;
    showKillsPerMinute?: boolean;
    showKillsPerHour?: boolean;
    showSessionTime?: boolean;
    showLastKill?: boolean;
    showAvgExpPerKill?: boolean;
    showExpPerMinute?: boolean;
    showResetButton?: boolean;
};
export type OverlayHudLayout = {
    offsetX: number;
    offsetY: number;
    width: number;
    height: number;
};
export type ProfileFeatures = {
    questlog: {
        enabled: boolean;
    };
};
/**
 * Per-Profil-Controller-Daten. Action-Pad-Position als Anchor + Pixel-Offset
 * gespeichert (statt als Bruchteil 0..1) — robust gegen Window-Resize bei
 * Unity-WebGL-HUDs mit eck-fixierten UI-Elementen.
 *
 * Anchor-Achsen:
 *   hAnchor: "left" (X=0) / "center" (X=W/2) / "right" (X=W)
 *   vAnchor: "top"  (Y=0) / "middle" (Y=H/2) / "bottom" (Y=H)
 * Trigger-Pixel = anchor + (offsetX, offsetY).
 */
export type ProfileActionPadAnchor = {
    hAnchor: "left" | "center" | "right";
    vAnchor: "top" | "middle" | "bottom";
    offsetX: number;
    offsetY: number;
};
/** Anzahl Name-Slots im Buff-Empfaenger-Panel (Party-Max in Flyff = 8). */
export const NAME_SLOT_COUNT = 8;
/**
 * Per-Button-Override. `null` = explizit "nicht belegt" (auch nicht Default).
 * Fehlender Key (undefined) = Default-Mapping benutzen. Werte sind entweder
 * Accelerator-Keys ("Space", "W", "1") oder Special-Actions mit `@`-Prefix
 * ("@actionPad").
 */
export type ProfileButtonMapping = {
    a?: string | null;
    b?: string | null;
    x?: string | null;
    y?: string | null;
    l1?: string | null;
    r1?: string | null;
    l2?: string | null;
    r2?: string | null;
    select?: string | null;
    start?: string | null;
    l3?: string | null;
    r3?: string | null;
    dpadUp?: string | null;
    dpadDown?: string | null;
    dpadLeft?: string | null;
    dpadRight?: string | null;
    // Steam-Deck Back-Paddles (Indizes 16–19). Auf Standard-Controllern werden
    // diese Bindings nie ausgeloest, weil das Gamepad sie nicht liefert.
    l4?: string | null;
    r4?: string | null;
    l5?: string | null;
    r5?: string | null;
};
/**
 * Modifier-Layer pro Schultertaste. `enabled` steuert ob der Layer im Router
 * angewandt wird; `buttons` haelt die Override-Eintraege. Beide Felder werden
 * persistiert — so bleiben Bindings erhalten wenn der User den Layer temporaer
 * deaktiviert (Toggle-UX).
 */
/**
 * Pro Face-Button (a/b/x/y) ein optionales Icon als data:image/png-URI.
 * Wird vom Belegungs-Overlay statt Symbol+Text angezeigt, falls gesetzt.
 * Ueber den Click-to-Capture-Lehrmodus aus dem laufenden Spiel erfasst.
 */
export type ProfileControllerIcons = {
    a?: string;
    b?: string;
    x?: string;
    y?: string;
};
export type ProfileControllerModifierLayer = {
    enabled?: boolean;
    buttons?: ProfileButtonMapping;
    icons?: ProfileControllerIcons;
};
/**
 * Modifier-Layer-Map: pro Schultertaste (l1/r1/l2/r2) ein optionales Override-
 * Mapping. Wenn die Schulter gehalten wird, der Layer enabled ist UND der
 * dort gemappte Knopf gedrueckt wird, kommt das Modifier-Mapping statt des
 * Defaults zum Einsatz. Fehlender Slot oder enabled=false = kein Layer aktiv.
 */
export type ProfileControllerModifiers = {
    l1?: ProfileControllerModifierLayer;
    r1?: ProfileControllerModifierLayer;
    l2?: ProfileControllerModifierLayer;
    r2?: ProfileControllerModifierLayer;
};
/**
 * Vom User gewaehlter Controller-Style. Steuert sowohl die SVG-Darstellung im
 * Controller-Tab als auch das Default-Mapping (Steam Deck nutzt
 * STEAMDECK_BUTTON_MAPPING mit Paddles vorbelegt, alle anderen das Standard-
 * DEFAULT_BUTTON_MAPPING). `"auto"` (oder fehlend) = Auto-Detect via gamepad.id,
 * Defaults bleiben Standard.
 */
export type ProfileControllerStyle = "auto" | "ps" | "xbox" | "steamdeck";
export type ProfileController = {
    actionPad?: ProfileActionPadAnchor | null;
    /**
     * Pro Buff-Empfaenger-Slot (0..NAME_SLOT_COUNT-1) ein Klick-Anker im
     * Party-Panel. `null` an einem Index = Slot nicht kalibriert. Tail-Slots
     * koennen weggelassen werden (Array kuerzer als NAME_SLOT_COUNT).
     */
    nameSlots?: Array<ProfileActionPadAnchor | null>;
    buttons?: ProfileButtonMapping;
    icons?: ProfileControllerIcons;
    modifiers?: ProfileControllerModifiers;
    style?: ProfileControllerStyle;
    /**
     * Buffer-Forward-Ziel: solange die Special-Action `@forwardHold` gehalten
     * wird, gehen alle Eingaben (Buttons + Sticks) an die WebContents dieses
     * Ziel-Profils statt an die Vordergrund-View. Use-Case: Main im Vorder-
     * grund weiterspielen, Buffer-Char (z.B. Ringmaster) im Hintergrund-Tab
     * remote drueckt. `null`/`undefined` = Buffer-Forward fuer dieses Profil
     * deaktiviert (Hold-Button no-op).
     */
    bufferTargetProfileId?: string | null;
    /**
     * Vom User im Controller-Tab gewaehlter Controller fuer dieses Profil —
     * der `gamepad.id`-String der Web-Gamepad-API. Der Preload-Polling-Loop
     * bevorzugt den Pad mit genau diesem `id` statt blind den ersten
     * verbundenen zu nehmen. Damit laesst sich z.B. ein zweites Session-
     * Fenster gezielt mit einem zweiten Controller steuern. `null`/`undefined`
     * = Automatik (erster verbundener Pad, bisheriges Verhalten).
     */
    gamepadId?: string | null;
    /**
     * Belegungs-Overlay (△ ○ ✕ □) im Spielfenster anzeigen. `undefined` =
     * an (Standard). Das Overlay erscheint ohnehin nur bei verbundenem Gamepad.
     */
    showOverlay?: boolean;
};
export type Profile = {
    id: string;
    name: string;
    createdAt: string;
    characterJobs?: Record<string, string>;
    server?: string;
    characterServers?: Record<string, string>;
    launchMode: LaunchMode;
    overlayTarget?: boolean;
    overlaySupportTarget?: boolean;
    overlayIconKey?: string;
    overlaySupportIconKey?: string;
    overlaySettings?: OverlaySettings;
    overlayHud?: OverlayHudLayout;
    features?: ProfileFeatures;
    characters?: string[];
    controller?: ProfileController;
};
function defaultOverlaySettings(): OverlaySettings {
    return {
        showExp: true,
        showDeltaExp: true,
        showTotalExp: false,
        showKillsSession: false,
        showKillsLifetime: false,
        showKillsPerMinute: false,
        showKillsPerHour: false,
        showSessionTime: false,
        showLastKill: false,
        showAvgExpPerKill: false,
        showExpPerMinute: false,
        showResetButton: true,
    };
}
function normalizeOverlaySettings(v: unknown): OverlaySettings {
    const d = defaultOverlaySettings();
    if (!v || typeof v !== "object")
        return d;
    const obj = v as Record<string, unknown>;
    const b = (x: unknown, fallback: boolean) => (typeof x === "boolean" ? x : fallback);
    return {
        showExp: b(obj.showExp, d.showExp!),
        showDeltaExp: b(obj.showDeltaExp, d.showDeltaExp!),
        showTotalExp: b(obj.showTotalExp, d.showTotalExp!),
        showKillsSession: b(obj.showKillsSession, d.showKillsSession!),
        showKillsLifetime: b(obj.showKillsLifetime, d.showKillsLifetime!),
        showKillsPerMinute: b(obj.showKillsPerMinute, d.showKillsPerMinute!),
        showKillsPerHour: b(obj.showKillsPerHour, d.showKillsPerHour!),
        showSessionTime: b(obj.showSessionTime, d.showSessionTime!),
        showLastKill: b(obj.showLastKill, d.showLastKill!),
        showAvgExpPerKill: b(obj.showAvgExpPerKill, d.showAvgExpPerKill!),
        showExpPerMinute: b(obj.showExpPerMinute, d.showExpPerMinute!),
        showResetButton: b(obj.showResetButton, d.showResetButton!),
    };
}
function defaultHudLayout(): OverlayHudLayout {
    return { offsetX: 12, offsetY: 12, width: 380, height: 320 };
}
function normalizeHudLayout(v: unknown): OverlayHudLayout {
    const d = defaultHudLayout();
    if (!v || typeof v !== "object")
        return d;
    const obj = v as Record<string, unknown>;
    const n = (x: unknown, fallback: number) => (Number.isFinite(Number(x)) ? Number(x) : fallback);
    const width = Math.max(260, n(obj.width, d.width));
    const height = Math.max(180, n(obj.height, d.height));
    return {
        offsetX: n(obj.offsetX, d.offsetX),
        offsetY: n(obj.offsetY, d.offsetY),
        width,
        height,
    };
}
function defaultFeatures(): ProfileFeatures {
    return { questlog: { enabled: false } };
}
const BUTTON_KEYS: Array<keyof ProfileButtonMapping> = [
    "a", "b", "x", "y",
    "l1", "r1", "l2", "r2",
    "select", "start", "l3", "r3",
    "dpadUp", "dpadDown", "dpadLeft", "dpadRight",
    "l4", "r4", "l5", "r5",
];

const FACE_KEYS: Array<keyof ProfileControllerIcons> = ["a", "b", "x", "y"];
const ICON_DATA_URI_MAX_LEN = 200_000; // ~150 KB base64 = ~110 KB PNG; mehr brauchen Skill-Icons nie

function normalizeIcons(v: unknown): ProfileControllerIcons | undefined {
    if (!v || typeof v !== "object") return undefined;
    const obj = v as Record<string, unknown>;
    const out: ProfileControllerIcons = {};
    let any = false;
    for (const k of FACE_KEYS) {
        const raw = obj[k];
        if (typeof raw !== "string") continue;
        if (!raw.startsWith("data:image/")) continue;
        if (raw.length > ICON_DATA_URI_MAX_LEN) continue;
        out[k] = raw;
        any = true;
    }
    return any ? out : undefined;
}

function normalizeButtonMapping(v: unknown): ProfileButtonMapping | undefined {
    if (!v || typeof v !== "object") return undefined;
    const obj = v as Record<string, unknown>;
    const out: ProfileButtonMapping = {};
    let any = false;
    for (const key of BUTTON_KEYS) {
        const raw = obj[key];
        if (raw === null) {
            out[key] = null;
            any = true;
        }
        else if (typeof raw === "string" && raw.length > 0 && raw.length <= 32) {
            out[key] = raw;
            any = true;
        }
    }
    return any ? out : undefined;
}

function normalizeController(v: unknown): ProfileController | undefined {
    if (!v || typeof v !== "object") return undefined;
    const obj = v as Record<string, unknown>;
    const out: ProfileController = {};
    let any = false;

    const parseAnchor = (raw: unknown): ProfileActionPadAnchor | null => {
        if (!raw || typeof raw !== "object") return null;
        const p = raw as Record<string, unknown>;
        const hAnchor = p.hAnchor === "left" || p.hAnchor === "center" || p.hAnchor === "right"
            ? p.hAnchor : null;
        const vAnchor = p.vAnchor === "top" || p.vAnchor === "middle" || p.vAnchor === "bottom"
            ? p.vAnchor : null;
        const offsetX = typeof p.offsetX === "number" && Number.isFinite(p.offsetX) ? p.offsetX : null;
        const offsetY = typeof p.offsetY === "number" && Number.isFinite(p.offsetY) ? p.offsetY : null;
        if (hAnchor === null || vAnchor === null || offsetX === null || offsetY === null) return null;
        return { hAnchor, vAnchor, offsetX, offsetY };
    };

    const padAnchor = parseAnchor(obj.actionPad);
    if (padAnchor) {
        out.actionPad = padAnchor;
        any = true;
    }

    if (Array.isArray(obj.nameSlots)) {
        const slots: Array<ProfileActionPadAnchor | null> = [];
        let anySlot = false;
        const max = Math.min(obj.nameSlots.length, NAME_SLOT_COUNT);
        for (let i = 0; i < max; i++) {
            const anchor = parseAnchor(obj.nameSlots[i]);
            slots.push(anchor);
            if (anchor) anySlot = true;
        }
        // Tail-Trim: trailing nulls weglassen, damit die JSON kompakt bleibt.
        while (slots.length > 0 && slots[slots.length - 1] === null) slots.pop();
        if (anySlot && slots.length > 0) {
            out.nameSlots = slots;
            any = true;
        }
    }

    const buttons = normalizeButtonMapping(obj.buttons);
    if (buttons) {
        out.buttons = buttons;
        any = true;
    }

    const icons = normalizeIcons(obj.icons);
    if (icons) {
        out.icons = icons;
        any = true;
    }

    const modRaw = obj.modifiers;
    if (modRaw && typeof modRaw === "object") {
        const mods = modRaw as Record<string, unknown>;
        const outMods: ProfileControllerModifiers = {};
        let anyMod = false;
        for (const slot of ["l1", "r1", "l2", "r2"] as const) {
            const slotRaw = mods[slot];
            if (!slotRaw || typeof slotRaw !== "object") continue;
            // Format-Detection: wenn das Objekt direkt ButtonMapping-Keys
            // enthaelt (a/b/x/...), ist es das alte flache Format → in den
            // neuen Layer-Wrapper migrieren. Sonst hat's enabled/buttons
            // Subkeys → neues Format direkt lesen.
            const slotObj = slotRaw as Record<string, unknown>;
            const hasLayerShape = "enabled" in slotObj || "buttons" in slotObj;
            let layer: ProfileControllerModifierLayer | undefined;
            if (hasLayerShape) {
                const enabled = typeof slotObj.enabled === "boolean" ? slotObj.enabled : true;
                const buttons = normalizeButtonMapping(slotObj.buttons);
                const icons = normalizeIcons(slotObj.icons);
                if (buttons || icons || enabled === false) {
                    layer = {
                        enabled,
                        ...(buttons ? { buttons } : {}),
                        ...(icons ? { icons } : {}),
                    };
                }
            }
            else {
                const buttons = normalizeButtonMapping(slotRaw);
                if (buttons) layer = { enabled: true, buttons };
            }
            if (layer) {
                outMods[slot] = layer;
                anyMod = true;
            }
        }
        if (anyMod) {
            out.modifiers = outMods;
            any = true;
        }
    }

    const bufferTarget = obj.bufferTargetProfileId;
    if (typeof bufferTarget === "string" && bufferTarget.length > 0) {
        out.bufferTargetProfileId = bufferTarget;
        any = true;
    } else if (bufferTarget === null) {
        // explizit auf null gesetzt → behalten als "deaktiviert"-Marker
        out.bufferTargetProfileId = null;
        any = true;
    }

    const styleRaw = obj.style;
    if (styleRaw === "auto" || styleRaw === "ps" || styleRaw === "xbox" || styleRaw === "steamdeck") {
        out.style = styleRaw;
        any = true;
    }

    const gamepadIdRaw = obj.gamepadId;
    if (typeof gamepadIdRaw === "string" && gamepadIdRaw.length > 0) {
        out.gamepadId = gamepadIdRaw;
        any = true;
    } else if (gamepadIdRaw === null) {
        // explizit auf null gesetzt → Automatik-Marker behalten
        out.gamepadId = null;
        any = true;
    }

    if (typeof obj.showOverlay === "boolean") {
        out.showOverlay = obj.showOverlay;
        any = true;
    }

    return any ? out : undefined;
}

function normalizeFeatures(v: unknown): ProfileFeatures {
    const base = defaultFeatures();
    if (!v || typeof v !== "object")
        return base;
    const obj = v as Record<string, unknown>;
    const ql = obj.questlog && typeof obj.questlog === "object" ? obj.questlog as Record<string, unknown> : {};
    return {
        questlog: {
            enabled: typeof ql.enabled === "boolean" ? ql.enabled : base.questlog.enabled,
        },
    };
}

function normalizeProfile(v: unknown): Profile | null {
    if (!v || typeof v !== "object")
        return null;
    const p = v as Record<string, unknown>;
    return {
        id: String(p.id ?? generateId()),
        name: String(p.name ?? "Profil"),
        createdAt: String(p.createdAt ?? new Date().toISOString()),
        characterJobs: (() => {
            // Migrate old single-job field to per-character jobs
            if (p.characterJobs && typeof p.characterJobs === "object" && !Array.isArray(p.characterJobs)) {
                const cj: Record<string, string> = {};
                for (const [k, v] of Object.entries(p.characterJobs as Record<string, unknown>)) {
                    if (typeof v === "string" && v) cj[k] = v;
                }
                return Object.keys(cj).length > 0 ? cj : undefined;
            }
            // Migration: old `job` field → assign to first character
            if (typeof p.job === "string" && p.job) {
                const chars = Array.isArray(p.characters) ? p.characters.filter((c: unknown): c is string => typeof c === "string" && c.length > 0) : [];
                if (chars.length > 0) {
                    return { [chars[0]]: p.job };
                }
            }
            return undefined;
        })(),
        server: typeof p.server === "string" && p.server.length > 0 ? p.server : undefined,
        characterServers: (() => {
            if (p.characterServers && typeof p.characterServers === "object" && !Array.isArray(p.characterServers)) {
                const cs: Record<string, string> = {};
                for (const [k, v] of Object.entries(p.characterServers as Record<string, unknown>)) {
                    if (typeof v === "string" && v) cs[k] = v;
                }
                return Object.keys(cs).length > 0 ? cs : undefined;
            }
            return undefined;
        })(),
        launchMode: (p.launchMode === "window" ? "window" : "tabs") as LaunchMode,
        overlayTarget: !!p.overlayTarget,
        overlaySupportTarget: !!p.overlaySupportTarget,
        overlayIconKey: typeof p.overlayIconKey === "string" ? p.overlayIconKey : "default",
        overlaySupportIconKey: typeof p.overlaySupportIconKey === "string" ? p.overlaySupportIconKey : "default",
        overlaySettings: normalizeOverlaySettings(p.overlaySettings),
        overlayHud: normalizeHudLayout(p.overlayHud),
        features: normalizeFeatures(p.features),
        characters: Array.isArray(p.characters)
            ? p.characters.filter((c): c is string => typeof c === "string" && c.length > 0).slice(0, 64)
            : undefined,
        controller: normalizeController(p.controller),
    };
}

const profileStore = createFileStore<Profile>({
    getPath: () => path.join(app.getPath("userData"), "user", "profiles", "profiles.json"),
    normalize: normalizeProfile,
});
export function createProfilesStore() {
    // In-memory cache for the hot 50 ms sync loops.
    // undefined = not yet loaded; null = no target set; string = profile id.
    // Invalidated whenever the overlay target is explicitly changed or a profile
    // is deleted (which might remove the current target).
    let overlayTargetIdCache: string | null | undefined = undefined;
    let overlaySupportTargetIdCache: string | null | undefined = undefined;

    return {
        async list(): Promise<Profile[]> {
            return profileStore.read();
        },
        async create(name: string): Promise<Profile[]> {
            return profileStore.update((ps) => [
                ...ps,
                {
                    id: generateId(),
                    name: name.trim() || "Profil",
                    createdAt: new Date().toISOString(),
                    launchMode: "tabs" as LaunchMode,
                    overlayTarget: false,
                    overlaySupportTarget: false,
                    overlayIconKey: "default",
                    overlaySupportIconKey: "default",
                    overlaySettings: defaultOverlaySettings(),
                    overlayHud: defaultHudLayout(),
                    features: defaultFeatures(),
                },
            ]);
        },
        async update(patch: Partial<Profile> & { id: string }): Promise<Profile[]> {
            // Generic patch may touch overlayTarget flags – invalidate caches.
            if (patch.overlayTarget !== undefined) overlayTargetIdCache = undefined;
            if (patch.overlaySupportTarget !== undefined) overlaySupportTargetIdCache = undefined;
            return profileStore.update((ps) =>
                ps.map((p) => {
                    if (p.id !== patch.id)
                        return p;
                    const mergedSettings = patch.overlaySettings !== undefined
                        ? normalizeOverlaySettings({ ...(p.overlaySettings ?? defaultOverlaySettings()), ...patch.overlaySettings })
                        : p.overlaySettings;
                    const mergedHud = patch.overlayHud !== undefined
                        ? normalizeHudLayout({ ...(p.overlayHud ?? defaultHudLayout()), ...patch.overlayHud })
                        : p.overlayHud;
                    const mergedFeatures = patch.features !== undefined
                        ? normalizeFeatures({ ...(p.features ?? defaultFeatures()), ...patch.features })
                        : p.features;
                    const mergedController = patch.controller !== undefined
                        ? normalizeController({ ...(p.controller ?? {}), ...patch.controller })
                        : p.controller;
                    return {
                        ...p,
                        ...patch,
                        overlaySettings: mergedSettings,
                        overlayHud: mergedHud,
                        features: mergedFeatures ?? defaultFeatures(),
                        controller: mergedController,
                    };
                })
            );
        },
        async delete(profileId: string): Promise<Profile[]> {
            // Deleted profile might have been the overlay target.
            if (overlayTargetIdCache === profileId) overlayTargetIdCache = undefined;
            if (overlaySupportTargetIdCache === profileId) overlaySupportTargetIdCache = undefined;
            return profileStore.update((ps) => ps.filter((p) => p.id !== profileId));
        },
        async clone(profileId: string, newName: string): Promise<Profile[]> {
            return profileStore.update((ps) => {
                const src = ps.find((p) => p.id === profileId);
                if (!src)
                    return ps;
                return [
                    ...ps,
                    {
                        ...src,
                        id: generateId(),
                        name: newName.trim() || `${src.name} (Copy)`,
                        createdAt: new Date().toISOString(),
                        overlayTarget: false,
                        overlaySupportTarget: false,
                        overlaySettings: normalizeOverlaySettings(src.overlaySettings),
                        overlayHud: normalizeHudLayout(src.overlayHud),
                        features: normalizeFeatures(src.features),
                    },
                ];
            });
        },
        async reorder(orderedIds: string[]): Promise<Profile[]> {
            return profileStore.update((ps) => {
                const map = new Map(ps.map((p) => [p.id, p]));
                const ordered = orderedIds.map((pid) => map.get(pid)).filter(Boolean) as Profile[];
                const rest = ps.filter((p) => !orderedIds.includes(p.id));
                return [...ordered, ...rest];
            });
        },
        async getOverlayTargetId(): Promise<string | null> {
            if (overlayTargetIdCache !== undefined) return overlayTargetIdCache;
            const ps = await profileStore.read();
            const targets = ps.filter((p) => p.overlayTarget).map((p) => p.id);
            overlayTargetIdCache = targets[0] ?? null;
            // Diagnostic removed — overlay target ID is cached after first read
            return overlayTargetIdCache;
        },
        async setOverlayTarget(profileId: string | null, iconKey?: string): Promise<Profile[]> {
            const result = await profileStore.update((ps) =>
                ps.map((p) => {
                    if (!profileId)
                        return { ...p, overlayTarget: false };
                    if (p.id !== profileId)
                        return { ...p, overlayTarget: false };
                    return {
                        ...p,
                        overlayTarget: true,
                        overlaySupportTarget: false, // same Profil kann nicht beide Rollen haben
                        overlayIconKey: iconKey ?? p.overlayIconKey ?? "default",
                    };
                })
            );
            overlayTargetIdCache = profileId;
            // If this profile was the support target it no longer is.
            if (profileId && overlaySupportTargetIdCache === profileId) overlaySupportTargetIdCache = null;
            return result;
        },
        async getOverlaySupportTargetId(): Promise<string | null> {
            if (overlaySupportTargetIdCache !== undefined) return overlaySupportTargetIdCache;
            const ps = await profileStore.read();
            overlaySupportTargetIdCache = ps.find((p) => p.overlaySupportTarget)?.id ?? null;
            return overlaySupportTargetIdCache;
        },
        async setOverlaySupportTarget(profileId: string | null, iconKey?: string): Promise<Profile[]> {
            const result = await profileStore.update((ps) =>
                ps.map((p) => {
                    if (!profileId)
                        return { ...p, overlaySupportTarget: false };
                    if (p.id !== profileId)
                        return { ...p, overlaySupportTarget: false };
                    return {
                        ...p,
                        overlayTarget: false, // gleiche Entität darf nicht beides sein
                        overlaySupportTarget: true,
                        overlaySupportIconKey: iconKey ?? p.overlaySupportIconKey ?? "default",
                    };
                })
            );
            overlaySupportTargetIdCache = profileId;
            // If this profile was the main overlay target it no longer is.
            if (profileId && overlayTargetIdCache === profileId) overlayTargetIdCache = null;
            return result;
        },
        async getOverlaySettings(profileId: string): Promise<OverlaySettings> {
            const p = await profileStore.findById(profileId);
            return normalizeOverlaySettings(p?.overlaySettings);
        },
        async patchOverlaySettings(profileId: string, patch: Partial<OverlaySettings>): Promise<OverlaySettings> {
            const next = await profileStore.update((ps) =>
                ps.map((p) => {
                    if (p.id !== profileId)
                        return p;
                    const merged = normalizeOverlaySettings({ ...(p.overlaySettings ?? defaultOverlaySettings()), ...patch });
                    return { ...p, overlaySettings: merged };
                })
            );
            const updated = next.find((p) => p.id === profileId);
            return normalizeOverlaySettings(updated?.overlaySettings);
        },
        async getOverlayHudLayout(profileId: string): Promise<OverlayHudLayout> {
            const p = await profileStore.findById(profileId);
            return normalizeHudLayout(p?.overlayHud);
        },
        async patchOverlayHudLayout(profileId: string, patch: Partial<OverlayHudLayout>): Promise<OverlayHudLayout> {
            const next = await profileStore.update((ps) =>
                ps.map((p) => {
                    if (p.id !== profileId)
                        return p;
                    const merged = normalizeHudLayout({ ...(p.overlayHud ?? defaultHudLayout()), ...patch });
                    return { ...p, overlayHud: merged };
                })
            );
            const updated = next.find((p) => p.id === profileId);
            return normalizeHudLayout(updated?.overlayHud);
        },
    };
}
