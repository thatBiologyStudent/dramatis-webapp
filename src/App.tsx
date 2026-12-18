import React, { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { idbGet, idbSet, requestPersistentStorage, withTimeout } from './utils/storage';
import { safeGet, safeSet } from './lib/storage';
import { IS_ADDON } from './config';
import { getMz } from './addon/mz';
import { addonRemove } from './addon/storageBridge';
import { saveDraftToMezzanine } from './addon/actions';
import type { AddonContext } from './addon/sdk/mezzanine';
import { X } from 'lucide-react';
import {
  ApiConfig,
  AppView,
  CharacterDraft,
  CreatorPreset,
  DiscordUser,
  DraftLocation,
  DraftNpc,
  ServerCommunityStatus,
} from './types';
import {
  BUILT_IN_PRESETS,
  buildInitialValuesForPreset,
  RETIRED_EXAMPLE_CHARACTERS,
  STARTER_CHARACTERS,
} from './data/presets';
import { getEffectivePresetFields, getMissingStandardFields } from './utils/tokens';
import { parseWorldCard } from './utils/worldCard';
import {
  deleteCommunityPresetApi,
  fetchAdminReviewQueue,
  fetchCurrentDiscordUser,
  fetchMyCommunitySubmissions,
  fetchPublicCommunityPresets,
  fetchServerStatus,
  logoutDiscordSession,
  requestDiscordAuthUrl,
  reviewCommunityPresetApi,
  setMemoryAuthToken,
  submitPublicPresetApi,
  updateCommunityPresetApi,
} from './utils/communityClient';
import { StepBuilder } from './components/StepBuilder';
import { PresetStudio } from './components/PresetStudio';
import { ApiSettingsView } from './components/ApiSettingsView';
import { AvatarFrame } from './components/AvatarFrame';
import { CreatorPageLink } from './components/CreatorPageLink';
import { OfflineIndicator } from './components/PWAInstallButton';
import { Chip, Dialog } from './ui';
import { useIsMobile } from './hooks/useIsMobile';
import { ShellProvider, type ShellState } from './shell/ShellContext';
import { AppShell } from './shell/AppShell';
import { Welcome } from './shell/Welcome';
import { PhoneTabs } from './shell/PhoneTabs';
import { CharactersPane } from './shell/CharactersPane';

const STORAGE_KEYS = {
  CUSTOM_PRESETS: 'dramatis_custom_presets_v1',
  CHARACTERS: 'dramatis_characters_v1',
  ACTIVE_CHAR: 'dramatis_active_character_v1',
  API_CONFIG: 'dramatis_api_config_v1',
};

/**
 * Addon build storage layout: mezzanine storage allows 5 MB per value, and a
 * draft with a portrait data URL can approach that, so drafts are stored one
 * per key (`dramatis_draft_<id>`) with an index key listing the ids — never
 * one big array blob. (Web build: unchanged, one array in localStorage/IDB.)
 */
const ADDON_CHARACTER_INDEX_KEY = 'dramatis_character_index_v1';
const addonDraftKey = (id: string) => `dramatis_draft_${id}`;

const DEFAULT_API_CONFIG: ApiConfig = {
  baseUrl: 'https://openrouter.ai/api/v1',
  apiKey: '',
  rememberKey: false,
  selectedModel: '',
  availableModels: [],
  temperature: 0.75,
  maxTokens: 2000,
  globalStylePrompt: '',
};

function safeReadJson<T>(key: string, fallback: T): T {
  try {
    const raw = safeGet(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [view, setView] = useState<AppView>('characters');

  // Dark only (Mezzanine look): index.html sets class="dark"; keep it enforced.
  useEffect(() => {
    document.documentElement.classList.add('dark');
  }, []);

  const [customPresets, setCustomPresets] = useState<CreatorPreset[]>(() =>
    safeReadJson<CreatorPreset[]>(STORAGE_KEYS.CUSTOM_PRESETS, [])
  );

  // Community presets + optional Discord creator session (never blocks offline local use)
  const [communityPresets, setCommunityPresets] = useState<CreatorPreset[]>([]);
  const [mySubmissions, setMySubmissions] = useState<CreatorPreset[]>([]);
  const [pendingReviews, setPendingReviews] = useState<CreatorPreset[]>([]);
  const [discordUser, setDiscordUser] = useState<DiscordUser | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [serverStatus, setServerStatus] = useState<ServerCommunityStatus | null>(null);

  const refreshCommunityData = useCallback(async (activeUser?: DiscordUser | null) => {
    try {
      const publicList = await fetchPublicCommunityPresets();
      setCommunityPresets(publicList);
    } catch {
      // Offline or API unavailable — built-in + local presets continue working
    }

    const effectiveUser = activeUser !== undefined ? activeUser : discordUser;
    if (effectiveUser) {
      try {
        const mine = await fetchMyCommunitySubmissions();
        setMySubmissions(mine);
      } catch {
        // ignore
      }
      if (effectiveUser.isAdmin) {
        try {
          const queue = await fetchAdminReviewQueue();
          setPendingReviews(queue);
        } catch {
          // ignore
        }
      } else {
        setPendingReviews([]);
      }
    } else {
      setMySubmissions([]);
      setPendingReviews([]);
    }
  }, [discordUser]);

  // Initial load of server status, public presets, and existing Discord session
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (IS_ADDON) {
        // Addon frame: no Discord session, server status or admin review (those
        // need popups and cookies). Public presets still load — communityClient
        // routes that one call through mz.net.fetch in addon mode.
        if (!cancelled) await refreshCommunityData(null);
        return;
      }
      try {
        const status = await fetchServerStatus();
        if (!cancelled) setServerStatus(status);
      } catch {
        // Offline
      }
      let user: DiscordUser | null = null;
      try {
        user = await fetchCurrentDiscordUser();
        if (!cancelled) setDiscordUser(user);
      } catch {
        // Offline
      }
      if (!cancelled) {
        await refreshCommunityData(user);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Listen for OAuth popup completion
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      const origin = event.origin;
      const isTrustedOrigin =
        origin === window.location.origin ||
        origin.endsWith('.run.app') ||
        origin.endsWith('.vercel.app') ||
        origin.startsWith('http://localhost:') ||
        origin.startsWith('https://localhost:');
      if (!isTrustedOrigin) return;

      const data = event.data as
        | { type?: string; token?: string; user?: DiscordUser; error?: string }
        | undefined;

      if (data?.type === 'OAUTH_AUTH_SUCCESS') {
        if (typeof data.token === 'string' && data.token) {
          setMemoryAuthToken(data.token);
        }
        setAuthLoading(false);
        setAuthError(null);
        if (data.user) {
          setDiscordUser(data.user);
          void refreshCommunityData(data.user);
        } else {
          void fetchCurrentDiscordUser().then((u) => {
            setDiscordUser(u);
            void refreshCommunityData(u);
          });
        }
      } else if (data?.type === 'OAUTH_AUTH_ERROR') {
        setAuthLoading(false);
        setAuthError(data.error || 'Discord sign-in could not be completed.');
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [refreshCommunityData]);

  const handleSignInDiscord = async () => {
    setAuthError(null);
    setAuthLoading(true);
    try {
      const { url } = await requestDiscordAuthUrl();
      const popup = window.open(
        url,
        'dramatis_discord_oauth',
        'width=540,height=720,scrollbars=yes,resizable=yes'
      );
      if (!popup) {
        setAuthLoading(false);
        setAuthError('Popup was blocked by your browser. Allow popups for Dramatis to sign in with Discord.');
        return;
      }
      // Reset loading state if user closes popup manually
      const poll = window.setInterval(() => {
        if (popup.closed) {
          window.clearInterval(poll);
          setAuthLoading(false);
        }
      }, 600);
    } catch (err) {
      setAuthLoading(false);
      setAuthError(err instanceof Error ? err.message : 'Could not start Discord sign-in.');
    }
  };

  const handleSignOutDiscord = async () => {
    setAuthError(null);
    try {
      await logoutDiscordSession();
    } catch {
      // ignore
    }
    setDiscordUser(null);
    setMySubmissions([]);
    setPendingReviews([]);
  };

  // Once a local preset's online copy is live, the local copy goes away and characters
  // that used it switch to the online one (field ids are kept, so nothing written is lost).
  const replaceLocalWithOnline = useCallback((localId: string, onlineId: string) => {
    setCustomPresets((prev) => prev.filter((p) => p.id !== localId));
    setCharacters((prev) =>
      prev.map((c) => (c.presetId === localId ? { ...c, presetId: onlineId } : c))
    );
  }, []);

  const handleSubmitPublicPreset = async (preset: CreatorPreset, verificationCode: string) => {
    const result = await submitPublicPresetApi(preset, verificationCode);
    await refreshCommunityData(discordUser);
    if (!preset.isBuiltIn && !preset.isCommunity) {
      if (result.autoApproved) {
        replaceLocalWithOnline(preset.id, result.preset.id);
      } else {
        // Keep the local copy while it is reviewed, linked to its online copy.
        setCustomPresets((prev) =>
          prev.map((p) => (p.id === preset.id ? { ...p, submittedAs: result.preset.id } : p))
        );
      }
    }
    return result;
  };

  const handleUpdateCommunityPreset = async (preset: CreatorPreset) => {
    const updated = await updateCommunityPresetApi(preset.id, preset);
    await refreshCommunityData(discordUser);
    return updated;
  };

  const handleDeleteCommunityPreset = async (presetId: string) => {
    await deleteCommunityPresetApi(presetId);
    setCharacters((prev) =>
      prev.map((c) =>
        c.presetId === presetId
          ? { ...c, presetId: BUILT_IN_PRESETS[0].id, activeStepIndex: 0 }
          : c
      )
    );
    await refreshCommunityData(discordUser);
  };

  const handleReviewCommunityPreset = async (
    presetId: string,
    decision: 'approved' | 'rejected',
    options: { reviewNote?: string; grantVerifiedCreator?: boolean }
  ) => {
    await reviewCommunityPresetApi(presetId, decision, options);
    await refreshCommunityData(discordUser);
  };

  // thatBio's own presets always come first; every other preset (other creators'
  // built-ins, published community presets, your local ones) follows newest first.
  const allPresets = useMemo(() => {
    const isOwner = (p: CreatorPreset) => Boolean(p.isBuiltIn) && p.id.startsWith('preset-thatbio-');
    const all = [...BUILT_IN_PRESETS, ...communityPresets, ...customPresets];
    const rest = all
      .filter((p) => !isOwner(p))
      .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
    return [...all.filter(isOwner), ...rest];
  }, [communityPresets, customPresets]);

  // Approved: replace the local copy. Rejected: unlink it so it can be edited and sent again.
  useEffect(() => {
    const liveIds = new Set(communityPresets.map((p) => p.id));
    const rejectedIds = new Set(
      mySubmissions.filter((p) => p.communityStatus === 'rejected').map((p) => p.id)
    );
    // Presets published before local copies were linked: recognise them by name plus
    // the exact same steps (publishing keeps step ids; "Duplicate & Edit" gives new ones).
    const signature = (p: CreatorPreset) =>
      `${p.name.trim().toLowerCase()}|${p.fields.map((f) => `${f.id}:${f.label}`).join('|')}`;
    const liveBySignature = new Map(communityPresets.map((p) => [signature(p), p.id]));
    const pendingBySignature = new Map(
      mySubmissions.filter((p) => p.communityStatus === 'pending').map((p) => [signature(p), p.id])
    );
    for (const local of customPresets) {
      if (!local.submittedAs) {
        const liveMatch = liveBySignature.get(signature(local));
        const pendingMatch = pendingBySignature.get(signature(local));
        if (liveMatch) {
          replaceLocalWithOnline(local.id, liveMatch);
        } else if (pendingMatch) {
          setCustomPresets((prev) =>
            prev.map((p) => (p.id === local.id ? { ...p, submittedAs: pendingMatch } : p))
          );
        }
        continue;
      }
      if (liveIds.has(local.submittedAs)) {
        replaceLocalWithOnline(local.id, local.submittedAs);
      } else if (rejectedIds.has(local.submittedAs)) {
        setCustomPresets((prev) =>
          prev.map((p) => (p.id === local.id ? { ...p, submittedAs: undefined } : p))
        );
      }
    }
  }, [communityPresets, mySubmissions, customPresets, replaceLocalWithOnline]);

  const [characters, setCharacters] = useState<CharacterDraft[]>(() => {
    const stored = safeReadJson<CharacterDraft[]>(STORAGE_KEYS.CHARACTERS, []);
    const kept = stored.filter((c) => RETIRED_EXAMPLE_CHARACTERS[c.id] !== c.updatedAt);
    return kept.length > 0 ? kept : STARTER_CHARACTERS;
  });

  const [activeCharacterId, setActiveCharacterId] = useState<string>(() => {
    const savedId = safeGet(STORAGE_KEYS.ACTIVE_CHAR);
    if (savedId) return savedId;
    return STARTER_CHARACTERS[0]?.id ?? '';
  });

  const [apiConfig, setApiConfig] = useState<ApiConfig>(() => {
    const saved = safeReadJson<Partial<ApiConfig>>(STORAGE_KEYS.API_CONFIG, {});
    return {
      ...DEFAULT_API_CONFIG,
      ...saved,
      apiKey: saved.rememberKey ? saved.apiKey || '' : '',
    };
  });

  // New Character Modal state
  const [newCharModalOpen, setNewCharModalOpen] = useState(false);
  const [newCharName, setNewCharName] = useState('');
  const [newCharTagline, setNewCharTagline] = useState('');
  const [newCharPresetId, setNewCharPresetId] = useState<string>(BUILT_IN_PRESETS[0].id);
  const [newCharIncludeExtra, setNewCharIncludeExtra] = useState<boolean>(false);

  // Settings opens as a dialog over the current view (replaces the old 'api' page)
  const [settingsOpen, setSettingsOpen] = useState(false);
  const isMobile = useIsMobile();

  // Characters and presets live in IndexedDB (room for portraits). The first render uses the
  // localStorage copy; once IndexedDB has answered, its copy wins. Nothing is written back
  // until that load finished, so a slow load can never overwrite saved work with old data.
  const [storageReady, setStorageReady] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  // Only write to IndexedDB in a session where reading it worked, so an older copy can never
  // overwrite newer data there after a failed or slow load.
  const idbUsable = useRef(false);
  // Addon build: ids of the drafts currently stored under their own keys, so
  // deleted drafts can be removed from mezzanine storage too.
  const addonDraftIds = useRef<string[]>([]);
  // Latest characters for async closures (e.g. the launch-context effect).
  const charactersRef = useRef(characters);
  useEffect(() => {
    charactersRef.current = characters;
  }, [characters]);
  useEffect(() => {
    let cancelled = false;
    requestPersistentStorage();
    void (async () => {
      try {
        const [storedChars, storedPresets] = await withTimeout(
          Promise.all([
            IS_ADDON
              ? loadAddonCharacters()
              : idbGet<CharacterDraft[]>(STORAGE_KEYS.CHARACTERS),
            idbGet<CreatorPreset[]>(STORAGE_KEYS.CUSTOM_PRESETS),
          ]),
          3000
        );
        if (cancelled) return;
        if (Array.isArray(storedChars)) {
          setCharacters(storedChars.filter((c) => RETIRED_EXAMPLE_CHARACTERS[c.id] !== c.updatedAt));
          if (IS_ADDON) addonDraftIds.current = storedChars.map((c) => c.id);
        }
        if (Array.isArray(storedPresets)) setCustomPresets(storedPresets);
        idbUsable.current = true;
      } catch {
        // IndexedDB unavailable or stuck: keep working from localStorage
      }
      if (!cancelled) setStorageReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  /** Addon build: read the draft index, then each draft under its own key. */
  const loadAddonCharacters = async (): Promise<CharacterDraft[] | undefined> => {
    const index = await idbGet<string[]>(ADDON_CHARACTER_INDEX_KEY);
    if (!Array.isArray(index)) return undefined;
    const drafts = await Promise.all(index.map((id) => idbGet<CharacterDraft>(addonDraftKey(id))));
    return drafts.filter((d): d is CharacterDraft => Boolean(d));
  };

  const persist = useCallback(async (key: string, value: unknown) => {
    // Addon build: drafts go one per key (5 MB per value limit in mezzanine
    // storage), with an index key listing the ids.
    if (IS_ADDON && key === STORAGE_KEYS.CHARACTERS) {
      const drafts = value as CharacterDraft[];
      const ids = drafts.map((d) => d.id);
      try {
        await withTimeout(idbSet(ADDON_CHARACTER_INDEX_KEY, ids), 5000);
        await Promise.all(drafts.map((d) => withTimeout(idbSet(addonDraftKey(d.id), d), 5000)));
        const removed = addonDraftIds.current.filter((id) => !ids.includes(id));
        for (const id of removed) addonRemove(addonDraftKey(id));
        addonDraftIds.current = ids;
        setSaveError(null);
      } catch {
        setSaveError(
          'Your latest changes could not be saved (addon storage is full or blocked). Save the card to Mezzanine to keep it safe.'
        );
      }
      return;
    }
    let savedSomewhere = false;
    try {
      localStorage.setItem(key, JSON.stringify(value));
      savedSomewhere = true;
    } catch {
      // full or blocked: fine as long as IndexedDB takes it
    }
    if (idbUsable.current) {
      try {
        await withTimeout(idbSet(key, value), 5000);
        savedSomewhere = true;
      } catch {
        // IndexedDB unavailable or stuck
      }
    }
    setSaveError(
      savedSomewhere
        ? null
        : 'Your latest changes could not be saved in this browser (storage is full or blocked). Export your characters from the Characters page to keep them safe.'
    );
  }, []);

  // Persist custom presets
  useEffect(() => {
    if (storageReady) void persist(STORAGE_KEYS.CUSTOM_PRESETS, customPresets);
  }, [customPresets, storageReady, persist]);

  // Persist characters
  useEffect(() => {
    if (storageReady) void persist(STORAGE_KEYS.CHARACTERS, characters);
  }, [characters, storageReady, persist]);

  // Persist active character
  useEffect(() => {
    safeSet(STORAGE_KEYS.ACTIVE_CHAR, activeCharacterId);
  }, [activeCharacterId]);

  // Persist API config (strip apiKey unless user explicitly opted in)
  useEffect(() => {
    const toSave: ApiConfig = {
      ...apiConfig,
      apiKey: apiConfig.rememberKey ? apiConfig.apiKey : '',
    };
    safeSet(STORAGE_KEYS.API_CONFIG, JSON.stringify(toSave));
  }, [apiConfig]);

  // Addon build: handle the launch context — the New Card menu
  // ({action:'newCard', contributionId}) or a card editor action
  // ({action:'cardAction', contributionId, cardId}). Runs once, after storage
  // has loaded so the import is not overwritten by the initial state.
  const launchHandled = useRef(false);
  useEffect(() => {
    if (!IS_ADDON || !storageReady || launchHandled.current) return;
    launchHandled.current = true;
    const host = getMz();
    if (!host) return;
    void (async () => {
      let ctx: AddonContext | null = null;
      try {
        ctx = await host.context();
      } catch {
        return;
      }
      if (!ctx) return;
      if (ctx.action === 'newCard') {
        const wantWorld = ctx.contributionId === 'world';
        const preset = wantWorld
          ? allPresets.find((p) => p.cardKind === 'world') ?? allPresets[0]
          : BUILT_IN_PRESETS[0];
        const now = new Date().toISOString();
        const name = wantWorld ? 'Untitled World' : 'Untitled Character';
        const created: CharacterDraft = {
          id: `char-${Date.now()}`,
          name,
          tagline: '',
          presetId: preset.id,
          avatarUrl: '',
          values: buildInitialValuesForPreset(preset, name, false),
          includeExtraStandardFields: false,
          depthPromptDepth: 4,
          completedFieldIds: [],
          activeStepIndex: 0,
          createdAt: now,
          updatedAt: now,
        };
        setCharacters((prev) => [created, ...prev]);
        setActiveCharacterId(created.id);
        setView('studio');
        return;
      }
      // cardAction: import the Mezzanine card into a draft, keeping its id so
      // "Save to Mezzanine" updates the same card instead of creating a new one.
      // If a draft for this card already exists, open it instead of importing
      // a duplicate.
      const existing = charactersRef.current.find((c) => c.mezzanineCardId === ctx.cardId);
      if (existing) {
        setActiveCharacterId(existing.id);
        setView('studio');
        return;
      }
      try {
        const got = await host.cards.get(ctx.cardId);
        handleImportV2Card(JSON.stringify(got.card), got.portrait, got.id);
      } catch (err) {
        console.warn('Could not import the Mezzanine card', err);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageReady, allPresets]);

  const activeCharacter = useMemo(() => {
    return characters.find((c) => c.id === activeCharacterId) || characters[0];
  }, [characters, activeCharacterId]);

  const activePreset = useMemo(() => {
    return (
      allPresets.find((p) => p.id === activeCharacter?.presetId) || allPresets[0]
    );
  }, [allPresets, activeCharacter?.presetId]);

  const updateActiveCharacter = (updater: (prev: CharacterDraft) => CharacterDraft) => {
    if (!activeCharacter) return;
    setCharacters((prevList) =>
      prevList.map((item) => (item.id === activeCharacter.id ? updater(item) : item))
    );
  };

  const openNewCharacterModal = (preselectedPresetId?: string) => {
    setNewCharName('');
    setNewCharTagline('');
    setNewCharPresetId(preselectedPresetId || activePreset?.id || BUILT_IN_PRESETS[0].id);
    setNewCharIncludeExtra(false);
    setNewCharModalOpen(true);
  };

  const handleCreateNewCharacter = (e: React.FormEvent) => {
    e.preventDefault();
    const now = new Date().toISOString();
    const selectedPreset =
      allPresets.find((p) => p.id === newCharPresetId) || allPresets[0];
    const charName =
      newCharName.trim() ||
      (selectedPreset?.cardKind === 'world' ? 'Untitled World' : 'Untitled Character');
    const seededValues = selectedPreset
      ? buildInitialValuesForPreset(selectedPreset, charName, newCharIncludeExtra)
      : {};

    const created: CharacterDraft = {
      id: `char-${Date.now()}`,
      name: charName,
      tagline: newCharTagline.trim(),
      presetId: newCharPresetId,
      avatarUrl: '',
      values: seededValues,
      includeExtraStandardFields: newCharIncludeExtra,
      depthPromptDepth: 4,
      completedFieldIds: [],
      activeStepIndex: 0,
      createdAt: now,
      updatedAt: now,
    };
    setCharacters((prev) => [created, ...prev]);
    setActiveCharacterId(created.id);
    setNewCharModalOpen(false);
    setView('studio');
  };

  const handleSavePreset = (preset: CreatorPreset) => {
    setCustomPresets((prev) => {
      const exists = prev.some((p) => p.id === preset.id);
      if (exists) {
        return prev.map((p) => (p.id === preset.id ? { ...preset, isBuiltIn: false } : p));
      }
      return [{ ...preset, isBuiltIn: false }, ...prev];
    });
  };

  const handleDeletePreset = (presetId: string) => {
    setCustomPresets((prev) => prev.filter((p) => p.id !== presetId));
    setCharacters((prev) =>
      prev.map((c) =>
        c.presetId === presetId
          ? { ...c, presetId: BUILT_IN_PRESETS[0].id, activeStepIndex: 0 }
          : c
      )
    );
  };

  const handleSwitchCharacterPreset = (nextPresetId: string) => {
    const nextPreset = allPresets.find((p) => p.id === nextPresetId);
    if (!nextPreset) return;
    updateActiveCharacter((prev) => {
      const seeded = buildInitialValuesForPreset(
        nextPreset,
        prev.name,
        Boolean(prev.includeExtraStandardFields)
      );
      return {
        ...prev,
        presetId: nextPresetId,
        values: { ...seeded, ...prev.values },
        activeStepIndex: 0,
        updatedAt: new Date().toISOString(),
      };
    });
  };

  const handleDuplicateCharacter = (characterId: string) => {
    const source = characters.find((c) => c.id === characterId);
    if (!source) return;
    const now = new Date().toISOString();
    const copy: CharacterDraft = {
      ...source,
      id: `char-${Date.now()}`,
      name: `${source.name} (Copy)`,
      createdAt: now,
      updatedAt: now,
      values: { ...source.values },
      completedFieldIds: [...source.completedFieldIds],
    };
    setCharacters((prev) => [copy, ...prev]);
  };

  const handleDeleteCharacter = (characterId: string) => {
    setCharacters((prev) => {
      const next = prev.filter((c) => c.id !== characterId);
      if (activeCharacterId === characterId) {
        setActiveCharacterId(next[0]?.id ?? '');
      }
      return next;
    });
  };

  const handleImportV2Card = (rawJson: string, avatarUrl?: string, mezzanineCardId?: string): { ok: boolean; error?: string } => {
    try {
      const parsed = JSON.parse(rawJson);
      const data = parsed?.data && typeof parsed.data === 'object' ? parsed.data : parsed;
      if (!data || typeof data.name !== 'string') {
        return { ok: false, error: 'File does not look like a Character Card V2 JSON (missing name).' };
      }

      const dramatisExt = data?.extensions?.dramatis;

      // World cards without a Dramatis extension: parse into the Miniworlds preset
      if (!dramatisExt) {
        const world = parseWorldCard(data);
        const worldPreset = allPresets.find((p) => p.id === 'preset-thatbio-miniworlds');
        if (world && worldPreset) {
          const worldValues: Record<string, string> = {};
          const setVal = (id: string, v: string) => {
            if (v.trim()) worldValues[id] = v;
          };
          setVal('mw-premise', world.premise);
          setVal('mw-rules', world.rules);
          setVal('mw-scenario', world.scenario);
          setVal('mw-first-mes', world.firstMes);
          setVal('mw-alt', world.alternateGreetings.join('\n---\n'));
          setVal('mw-system', world.systemPrompt);
          setVal('mw-post', world.postHistory);
          setVal('mw-tags', world.tags.join(', '));
          const nowWorld = new Date().toISOString();
          const importedWorld: CharacterDraft = {
            id: `char-${Date.now()}`,
            name: data.name.trim() || 'Imported World',
            tagline: 'Imported world card',
            presetId: worldPreset.id,
            avatarUrl: avatarUrl || '',
            values: worldValues,
            standardOverrides: {},
            includeExtraStandardFields: false,
            depthPromptDepth: 4,
            completedFieldIds: Object.keys(worldValues).filter(
              (k) => (worldValues[k] || '').trim().length > 0
            ),
            activeStepIndex: 0,
            createdAt: nowWorld,
            updatedAt: nowWorld,
            npcs: world.npcs,
            locations: world.locations,
            ...(mezzanineCardId ? { mezzanineCardId } : {}),
          };
          setCharacters((prev) => [importedWorld, ...prev]);
          setActiveCharacterId(importedWorld.id);
          setView('studio');
          return { ok: true };
        }
      }

      const matchedPreset =
        allPresets.find((p) => p.id === dramatisExt?.presetId) || BUILT_IN_PRESETS[0];

      const depthPromptObj = data?.extensions?.depth_prompt || parsed?.extensions?.depth_prompt;
      const depthPromptText =
        typeof depthPromptObj?.prompt === 'string' ? depthPromptObj.prompt.trim() : '';
      const depthPromptDepth =
        typeof depthPromptObj?.depth === 'number' && Number.isFinite(depthPromptObj.depth)
          ? depthPromptObj.depth
          : 4;

      const missingSlots = new Set(getMissingStandardFields(matchedPreset).map((f) => f.cardMapping));
      const hasExtraStandardContent =
        (missingSlots.has('character_note') && Boolean(depthPromptText)) ||
        (missingSlots.has('system_prompt') && Boolean(data.system_prompt)) ||
        (missingSlots.has('post_history_instructions') && Boolean(data.post_history_instructions)) ||
        (missingSlots.has('personality') && Boolean(data.personality));

      const includeExtra = Boolean(dramatisExt?.includeExtraStandardFields) || hasExtraStandardContent;

      const values: Record<string, string> = {};
      const standardOverrides: CharacterDraft['standardOverrides'] = {};

      if (dramatisExt?.fieldValues && typeof dramatisExt.fieldValues === 'object') {
        Object.assign(values, dramatisExt.fieldValues);
        if (dramatisExt?.standardOverrides && typeof dramatisExt.standardOverrides === 'object') {
          Object.assign(standardOverrides, dramatisExt.standardOverrides);
        }
      } else {
        // Map standard Card V2 fields onto matching slots of the preset (+ enabled extra standard fields)
        const targetFields = getEffectivePresetFields(matchedPreset, includeExtra);
        for (const field of targetFields) {
          if (field.cardMapping === 'description' && data.description && !values[field.id]) {
            values[field.id] = String(data.description);
          } else if (field.cardMapping === 'personality' && data.personality && !values[field.id]) {
            values[field.id] = String(data.personality);
          } else if (field.cardMapping === 'scenario' && data.scenario && !values[field.id]) {
            values[field.id] = String(data.scenario);
          } else if (field.cardMapping === 'first_mes' && data.first_mes && !values[field.id]) {
            values[field.id] = String(data.first_mes);
          } else if (field.cardMapping === 'mes_example' && data.mes_example && !values[field.id]) {
            values[field.id] = String(data.mes_example);
          } else if (field.cardMapping === 'character_note' && depthPromptText && !values[field.id]) {
            values[field.id] = depthPromptText;
          } else if (field.cardMapping === 'creator_notes' && data.creator_notes && !values[field.id]) {
            values[field.id] = String(data.creator_notes);
          } else if (field.cardMapping === 'system_prompt' && data.system_prompt && !values[field.id]) {
            values[field.id] = String(data.system_prompt);
          } else if (
            field.cardMapping === 'post_history_instructions' &&
            data.post_history_instructions &&
            !values[field.id]
          ) {
            values[field.id] = String(data.post_history_instructions);
          } else if (
            field.cardMapping === 'tags' &&
            Array.isArray(data.tags) &&
            data.tags.length > 0 &&
            !values[field.id]
          ) {
            values[field.id] = data.tags.join(', ');
          }
        }
        // Preserve any standard slots the preset didn't directly map
        if (depthPromptText && !Object.values(values).includes(depthPromptText)) {
          standardOverrides.character_note = depthPromptText;
        }
        if (data.system_prompt && !Object.values(values).includes(String(data.system_prompt))) {
          standardOverrides.system_prompt = String(data.system_prompt);
        }
        if (
          data.post_history_instructions &&
          !Object.values(values).includes(String(data.post_history_instructions))
        ) {
          standardOverrides.post_history_instructions = String(data.post_history_instructions);
        }
        if (data.creator_notes && !Object.values(values).includes(String(data.creator_notes))) {
          standardOverrides.creator_notes = String(data.creator_notes);
        }
        if (Array.isArray(data.tags) && data.tags.length > 0 && !Object.values(values).includes(data.tags.join(', '))) {
          standardOverrides.tags = data.tags.join(', ');
        }
      }

      // Restore world-card rosters (People / Places) from Dramatis world exports
      const rosterStr = (v: unknown) => (typeof v === 'string' ? v : '');
      const rosterKeywords = (v: unknown) =>
        Array.isArray(v) ? v.filter((s): s is string => typeof s === 'string') : undefined;
      const rosterObjects = (raw: unknown): Record<string, unknown>[] =>
        Array.isArray(raw)
          ? raw.filter((e): e is Record<string, unknown> => Boolean(e) && typeof e === 'object')
          : [];
      const importedNpcs: DraftNpc[] = rosterObjects(dramatisExt?.npcs).map((e, i) => ({
        id: typeof e.id === 'string' && e.id ? e.id : `npc-${Date.now()}-${i}`,
        name: rosterStr(e.name),
        short_description: rosterStr(e.short_description),
        visual_tags: rosterStr(e.visual_tags),
        keywords: rosterKeywords(e.keywords),
      }));
      const importedLocations: DraftLocation[] = rosterObjects(dramatisExt?.locations).map((e, i) => ({
        id: typeof e.id === 'string' && e.id ? e.id : `loc-${Date.now()}-${i}`,
        name: rosterStr(e.name),
        description: rosterStr(e.description),
        visual_tags: rosterStr(e.visual_tags),
        keywords: rosterKeywords(e.keywords),
      }));

      const now = new Date().toISOString();
      const imported: CharacterDraft = {
        id: `char-${Date.now()}`,
        name: data.name.trim() || 'Imported Character',
        tagline: typeof dramatisExt?.tagline === 'string' ? dramatisExt.tagline : 'Imported Card V2',
        presetId: matchedPreset.id,
        avatarUrl: avatarUrl || '',
        values,
        standardOverrides,
        ...(Array.isArray(dramatisExt?.npcs) ? { npcs: importedNpcs } : {}),
        ...(Array.isArray(dramatisExt?.locations) ? { locations: importedLocations } : {}),
        includeExtraStandardFields: includeExtra,
        depthPromptDepth,
        completedFieldIds: Object.keys(values).filter((k) => (values[k] || '').trim().length > 0),
        activeStepIndex: 0,
        createdAt: now,
        updatedAt: now,
        ...(mezzanineCardId ? { mezzanineCardId } : {}),
      };

      setCharacters((prev) => [imported, ...prev]);
      setActiveCharacterId(imported.id);
      setView('studio');
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? `Invalid JSON: ${err.message}` : 'Could not read JSON file.',
      };
    }
  };

  /** Addon build: save a draft as a Mezzanine card (create, or update when the
   *  draft already has a mezzanineCardId), then remember the returned id. */
  const handleSaveToMezzanine = async (character: CharacterDraft): Promise<void> => {
    const host = getMz();
    const preset = allPresets.find((p) => p.id === character.presetId) ?? allPresets[0];
    if (!host || !preset) return;
    try {
      const { id: cardId, hash } = await saveDraftToMezzanine(character, preset);
      setCharacters((prev) =>
        prev.map((c) =>
          c.id === character.id
            ? {
                ...c,
                mezzanineCardId: cardId,
                mezzanineSavedHash: hash,
                updatedAt: new Date().toISOString(),
              }
            : c
        )
      );
      await host.ui.toast({
        type: 'success',
        title: character.mezzanineCardId ? 'Card updated in Mezzanine' : 'Card saved to Mezzanine',
        description: character.name || undefined,
      });
    } catch (err) {
      await host.ui.toast({
        type: 'error',
        title: 'Could not save to Mezzanine',
        description: err instanceof Error ? err.message : String(err),
      });
    }
  };

  const handleExportWorkspaceBackup = () => {
    const payload = {
      app: 'Dramatis',
      exportedAt: new Date().toISOString(),
      customPresets,
      characters,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dramatis-studio-backup.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleImportWorkspaceBackup = (rawJson: string): { ok: boolean; error?: string } => {
    try {
      const parsed = JSON.parse(rawJson);
      if (!parsed || (!Array.isArray(parsed.characters) && !Array.isArray(parsed.customPresets))) {
        return { ok: false, error: 'Backup JSON must contain characters or customPresets arrays.' };
      }
      if (Array.isArray(parsed.customPresets)) {
        setCustomPresets(parsed.customPresets);
      }
      if (Array.isArray(parsed.characters) && parsed.characters.length > 0) {
        setCharacters(parsed.characters);
        setActiveCharacterId(parsed.characters[0].id);
      }
      return { ok: true };
    } catch {
      return { ok: false, error: 'Invalid backup JSON file.' };
    }
  };

  const openCharacter = (id: string) => {
    setActiveCharacterId(id);
    setView('studio');
  };

  const shellValue: ShellState = {
    characters,
    presets: allPresets,
    activeCharacterId,
    view,
    setView,
    openCharacter,
    openNewCharacterModal,
    duplicateCharacter: handleDuplicateCharacter,
    deleteCharacter: handleDeleteCharacter,
    importV2Card: handleImportV2Card,
    openSettings: () => setSettingsOpen(true),
    saveToMezzanine: handleSaveToMezzanine,
  };

  const saveErrorAlert = saveError ? (
    <div
      role="alert"
      className="shrink-0 border-b border-red-500/40 bg-red-950/80 px-4 py-2.5 text-center text-xs text-red-200"
    >
      {saveError}
    </div>
  ) : null;

  const stepBuilder =
    activeCharacter && activePreset ? (
      <StepBuilder
        character={activeCharacter}
        preset={activePreset}
        allPresets={allPresets}
        apiConfig={apiConfig}
        onUpdateCharacter={updateActiveCharacter}
        onOpenApiSetup={() => setSettingsOpen(true)}
        onSwitchPreset={handleSwitchCharacterPreset}
      />
    ) : null;

  const presetStudio = (
    <PresetStudio
      presets={allPresets}
      apiConfig={apiConfig}
      discordUser={discordUser}
      authLoading={authLoading}
      authError={authError}
      serverStatus={serverStatus}
      mySubmissions={mySubmissions}
      pendingReviews={pendingReviews}
      onSignInDiscord={handleSignInDiscord}
      onSignOutDiscord={handleSignOutDiscord}
      onSubmitPublicPreset={handleSubmitPublicPreset}
      onUpdateCommunityPreset={handleUpdateCommunityPreset}
      onDeleteCommunityPreset={handleDeleteCommunityPreset}
      onReviewCommunityPreset={handleReviewCommunityPreset}
      onRefreshCommunity={() => void refreshCommunityData(discordUser)}
      onSavePreset={handleSavePreset}
      onDeletePreset={handleDeletePreset}
      onStartCharacterWithPreset={(presetId) => openNewCharacterModal(presetId)}
      onOpenApiSetup={() => setSettingsOpen(true)}
      onOpenSettings={() => setSettingsOpen(true)}
    />
  );

  // Desktop centre: StepBuilder keeps its own header (the one view without the 57px bar).
  let desktopCentre: ReactNode;
  if (view === 'studio' && stepBuilder) {
    // StepBuilder draws its own 57px header and manages its own scroll columns
    desktopCentre = stepBuilder;
  } else if (view === 'presets') {
    // PresetStudio draws its own 57px header (with the preset actions) and scroll columns
    desktopCentre = presetStudio;
  } else {
    // 'characters', or 'studio' with no character: the Welcome view (own 57px header)
    desktopCentre = <Welcome />;
  }

  const phoneTitle =
    view === 'studio' ? activeCharacter?.name || 'Studio' : view === 'presets' ? 'Presets' : 'Characters';

  return (
    <ShellProvider value={shellValue}>
      <div className="flex h-dvh flex-col overflow-hidden bg-[#0B0B0D] text-[#ECEAE4]">
        {isMobile ? (
          <>
            {/* slim phone top bar */}
            <header className="flex h-12 shrink-0 items-center border-b border-[#212129] bg-[#0F0F13] px-4">
              <span className="truncate font-display text-[15px] font-semibold text-[#ECEAE4]">{phoneTitle}</span>
            </header>
            {saveErrorAlert}
            <div className="flex min-h-0 flex-1 flex-col">
              {view === 'characters' && <CharactersPane />}
              {view === 'studio' && (stepBuilder ?? <Welcome showHeader={false} />)}
              {view === 'presets' && presetStudio}
            </div>
            <PhoneTabs />
          </>
        ) : (
          <AppShell
            centre={
              <>
                {saveErrorAlert}
                {desktopCentre}
              </>
            }
          />
        )}

        {/* Settings dialog over the current view (replaces the old 'api' page) */}
        <Dialog
          open={settingsOpen}
          onClose={() => setSettingsOpen(false)}
          title="Settings"
          width={880}
          fullscreen={isMobile}
          className={isMobile ? undefined : 'flex max-h-[88vh] flex-col'}
          contentClassName="min-h-0 flex-1 overflow-y-auto"
        >
          <ApiSettingsView
            apiConfig={apiConfig}
            onUpdateApiConfig={(patch) => setApiConfig((prev) => ({ ...prev, ...patch }))}
            onExportWorkspaceBackup={handleExportWorkspaceBackup}
            onImportWorkspaceBackup={handleImportWorkspaceBackup}
          />
        </Dialog>

      {/* New Card Modal (Choose Creator Preset + Begin at Step 01) */}
      {newCharModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Start a new card"
        >
          <form
            onSubmit={handleCreateNewCharacter}
            className="w-full max-w-lg rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#16161B] p-6 shadow-2xl space-y-5"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="font-display text-xl font-semibold text-zinc-900 dark:text-zinc-100">
                  Start a new card
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                  Pick a creator preset layout to walk through one step at a time.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setNewCharModalOpen(false)}
                aria-label="Close modal"
                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3.5">
              <div>
                <label
                  htmlFor="new-char-name"
                  className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5"
                >
                  Name
                </label>
                <input
                  id="new-char-name"
                  type="text"
                  autoFocus
                  value={newCharName}
                  onChange={(e) => setNewCharName(e.target.value)}
                  placeholder="e.g., Isolde Vance"
                  className="w-full min-h-[44px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#101014] px-3.5 py-2 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label
                  htmlFor="new-char-tagline"
                  className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5"
                >
                  One-Line Role or Premise (optional)
                </label>
                <input
                  id="new-char-tagline"
                  type="text"
                  value={newCharTagline}
                  onChange={(e) => setNewCharTagline(e.target.value)}
                  placeholder="e.g., Retired cartographer guarding an unlisted archipelago"
                  className="w-full min-h-[44px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#101014] px-3.5 py-2 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <p className="text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-2">
                  Creator Preset Layout
                </p>
                <div className="max-h-72 overflow-y-auto space-y-2.5 pr-1">
                  {[
                    { label: 'Characters', presets: allPresets.filter((p) => p.cardKind !== 'world') },
                    { label: 'Worlds', presets: allPresets.filter((p) => p.cardKind === 'world') },
                  ].map((group) =>
                    group.presets.length === 0 ? null : (
                      <div key={group.label} className="space-y-2.5">
                        <p className="text-[11px] font-medium text-[#9C988D]">{group.label}</p>
                        {group.presets.map((preset) => {
                          const selected = newCharPresetId === preset.id;
                    return (
                      <div
                        key={preset.id}
                        role="button"
                        tabIndex={0}
                        aria-pressed={selected}
                        onClick={() => setNewCharPresetId(preset.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setNewCharPresetId(preset.id);
                          }
                        }}
                        className={`w-full rounded-xl border p-3.5 text-left transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-500/50 ${
                          selected
                            ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-500/15'
                            : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-[#101014] hover:border-zinc-300 dark:hover:border-zinc-700'
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <AvatarFrame
                            src={preset.authorAvatar}
                            name={preset.author}
                            size="sm"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
                              <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                                {preset.name}
                              </span>
                              {preset.cardKind === 'world' && <Chip>World</Chip>}
                              <span className="text-xs font-mono tabular-nums text-zinc-500 dark:text-zinc-400 shrink-0">
                                {preset.fields.length} steps
                              </span>
                            </div>
                            <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                                <span className="font-medium text-zinc-700 dark:text-zinc-300">
                                  {preset.author}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span className="text-blue-600 dark:text-blue-400 font-medium">
                                  {preset.theme || 'General RP'}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span>{preset.formatStyle.toUpperCase()}</span>
                              </div>
                              <CreatorPageLink
                                url={preset.authorUrl}
                                platform={preset.authorPlatform}
                                authorName={preset.author}
                                size="xs"
                              />
                            </div>
                            <p className="mt-1.5 text-xs text-zinc-500 dark:text-zinc-400 line-clamp-2 leading-relaxed">
                              {preset.description}
                            </p>
                          </div>
                        </div>
                      </div>
                          );
                        })}
                      </div>
                    )
                  )}
                </div>
              </div>

              {(() => {
                const chosenPreset =
                  allPresets.find((p) => p.id === newCharPresetId) || allPresets[0];
                const missing = chosenPreset ? getMissingStandardFields(chosenPreset) : [];
                if (missing.length === 0) return null;
                return (
                  <button
                    type="button"
                    role="switch"
                    aria-checked={newCharIncludeExtra}
                    onClick={() => setNewCharIncludeExtra((prev) => !prev)}
                    className="w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#101014] px-3.5 py-3 text-left hover:border-blue-500/60 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-xs font-medium text-zinc-900 dark:text-zinc-100">
                        Also enable missing standard card fields
                      </span>
                      <span
                        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                          newCharIncludeExtra ? 'bg-blue-600' : 'bg-zinc-300 dark:bg-zinc-700'
                        }`}
                      >
                        <span
                          className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                            newCharIncludeExtra ? 'translate-x-4.5' : 'translate-x-1'
                          }`}
                        />
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                      Adds {missing.map((f) => f.label).join(', ')} to your step sequence (you can also toggle this anytime inside Studio).
                    </p>
                  </button>
                );
              })()}
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setNewCharModalOpen(false)}
                className="min-h-[42px] rounded-xl border border-zinc-200 dark:border-zinc-800 px-4 py-2 text-sm font-medium text-zinc-700 dark:text-zinc-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[42px] rounded-xl bg-blue-600 px-5 py-2 text-sm font-medium text-[#1A1208] hover:bg-blue-700 transition-colors cursor-pointer"
              >
                Begin Step 01
              </button>
            </div>
          </form>
        </div>
      )}

        <OfflineIndicator />
      </div>
    </ShellProvider>
  );
}
