import React, { useMemo, useState } from 'react';
import { deleteDoc, deleteField, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import {
  BookOpen,
  CheckCircle2,
  Download,
  Edit3,
  Film,
  Layers,
  Lock,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { useAuth } from '../../context/AuthContext';
import { normalizePlanTier } from '../../shared/entitlements';
import type { CatalogTitleDoc, CatalogUnitDoc, MediaDetail, MediaType, PlanTier } from '../../types/anivora';
import type { AdminContextShared } from './adminTypes';
import { ConfirmDialog, formatTs, toMillis } from './adminTypes';

const PAGE_SIZE = 8;

interface TitleFormState {
  id: string;
  anilistId: string;
  title: string;
  titleRomaji: string;
  synopsis: string;
  coverImage: string;
  bannerImage: string;
  format: string;
  releaseYear: string;
  season: string;
  genresCsv: string;
  studiosCsv: string;
  status: CatalogTitleDoc['status'];
  rightsDocumented: boolean;
  rightsHolder: string;
  rightsNotes: string;
  accessTier: PlanTier;
  episodeCount: number;
  chapterCount: number;
}

function emptyTitleForm(mediaType: MediaType): TitleFormState {
  return {
    id: '',
    anilistId: '',
    title: '',
    titleRomaji: '',
    synopsis: '',
    coverImage: '',
    bannerImage: '',
    format: mediaType === 'ANIME' ? 'TV' : 'MANGA',
    releaseYear: String(new Date().getFullYear()),
    season: mediaType === 'ANIME' ? 'SPRING' : '',
    genresCsv: '',
    studiosCsv: '',
    status: 'DRAFT',
    rightsDocumented: false,
    rightsHolder: '',
    rightsNotes: '',
    accessTier: 'FREE',
    episodeCount: 0,
    chapterCount: 0,
  };
}

export function AdminContentCms({
  mediaType,
  shared,
}: {
  mediaType: MediaType;
  shared: AdminContextShared;
}) {
  const { firebaseUser, userPublic, isPrimaryAdmin, contentAccessMap, getIdToken } = useAuth();
  const { catalogTitles, catalogUnitsByTitle, recordAudit, notifySuccess, notifyError } = shared;
  const canManageCatalog =
    isPrimaryAdmin || userPublic?.role === 'ADMIN' || userPublic?.role === 'SUPER_ADMIN';

  const isAnime = mediaType === 'ANIME';
  const unitLabel = isAnime ? 'Episode' : 'Chapter';

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PUBLISHED' | 'DRAFT' | 'UNPUBLISHED'>('ALL');
  const [sortBy, setSortBy] = useState<'UPDATED' | 'TITLE' | 'UNITS'>('UPDATED');
  const [page, setPage] = useState(1);

  const [editorOpen, setEditorOpen] = useState(false);
  const [isEditingExisting, setIsEditingExisting] = useState(false);
  const [form, setForm] = useState<TitleFormState>(() => emptyTitleForm(mediaType));
  const [importingCatalog, setImportingCatalog] = useState(false);
  const [savingTitle, setSavingTitle] = useState(false);

  const [unitsModalTitleId, setUnitsModalTitleId] = useState<string | null>(null);
  const unitsModalTitle = useMemo(
    () => (unitsModalTitleId ? catalogTitles.find((t) => t.id === unitsModalTitleId) || null : null),
    [catalogTitles, unitsModalTitleId]
  );
  const [unitNumber, setUnitNumber] = useState(1);
  const [unitTitle, setUnitTitle] = useState('');
  const [unitSynopsis, setUnitSynopsis] = useState('');
  const [unitDurationOrPages, setUnitDurationOrPages] = useState(isAnime ? 24 : 28);
  const [unitAssetRef, setUnitAssetRef] = useState('');
  const [unitStatus, setUnitStatus] = useState<CatalogUnitDoc['status']>('READY');
  const [unitPublished, setUnitPublished] = useState(false);
  const [savingUnit, setSavingUnit] = useState(false);
  const [busyUnitId, setBusyUnitId] = useState<string | null>(null);

  const [confirmState, setConfirmState] = useState<{
    title: string;
    message: string;
    danger?: boolean;
    confirmLabel: string;
    onConfirm: () => Promise<void>;
  } | null>(null);

  const filtered = useMemo(() => {
    const base = catalogTitles.filter((t) => t.mediaType === mediaType);
    const matched = base.filter((t) => {
      if (statusFilter !== 'ALL' && t.status !== statusFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        return (
          t.title.toLowerCase().includes(q) ||
          (t.titleRomaji || '').toLowerCase().includes(q) ||
          t.rightsHolder.toLowerCase().includes(q) ||
          t.genres.some((g) => g.toLowerCase().includes(q))
        );
      }
      return true;
    });
    matched.sort((a, b) => {
      if (sortBy === 'TITLE') return a.title.localeCompare(b.title);
      if (sortBy === 'UNITS') {
        const countA = isAnime ? a.episodeCount : a.chapterCount;
        const countB = isAnime ? b.episodeCount : b.chapterCount;
        return countB - countA;
      }
      return toMillis(b.updatedAt) - toMillis(a.updatedAt);
    });
    return matched;
  }, [catalogTitles, mediaType, statusFilter, search, sortBy, isAnime]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paged = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const openNewTitle = () => {
    setIsEditingExisting(false);
    setForm(emptyTitleForm(mediaType));
    setEditorOpen(true);
  };

  const openEditTitle = (item: CatalogTitleDoc) => {
    setIsEditingExisting(true);
    setForm({
      id: item.id,
      anilistId: item.anilistId ? String(item.anilistId) : '',
      title: item.title,
      titleRomaji: item.titleRomaji || '',
      synopsis: item.synopsis,
      coverImage: item.coverImage,
      bannerImage: item.bannerImage || '',
      format: item.format,
      releaseYear: item.releaseYear ? String(item.releaseYear) : '',
      season: item.season || '',
      genresCsv: item.genres.join(', '),
      studiosCsv: item.studios.join(', '),
      status: item.status,
      rightsDocumented: item.rightsDocumented,
      rightsHolder: item.rightsHolder,
      rightsNotes: item.rightsNotes || '',
      accessTier: normalizePlanTier(
        (item.anilistId ? contentAccessMap[`${mediaType}_${item.anilistId}`] : undefined) ||
          item.accessTier ||
          'FREE'
      ),
      episodeCount: item.episodeCount,
      chapterCount: item.chapterCount,
    });
    setEditorOpen(true);
  };

  const handleImportCatalog = async () => {
    const idNum = Number(form.anilistId.trim());
    if (!Number.isInteger(idNum) || idNum <= 0) {
      notifyError('Enter a valid positive Catalog numeric ID to import metadata.');
      return;
    }
    setImportingCatalog(true);
    try {
      const res = await fetch(`/api/catalogue/media/${mediaType}/${idNum}`);
      if (!res.ok) throw new Error('Catalog title ID not found.');
      const detail = (await res.json()) as MediaDetail;
      setForm((prev) => ({
        ...prev,
        id: prev.id || `${mediaType}_${detail.id}`,
        title: detail.title.slice(0, 195),
        titleRomaji: (detail.titleRomaji || '').slice(0, 195),
        synopsis: (detail.description || 'Synopsis imported from catalog.').slice(0, 1950),
        coverImage: (detail.coverImage || '').slice(0, 490),
        bannerImage: (detail.bannerImage || '').slice(0, 490),
        format: (detail.format || (isAnime ? 'TV' : 'MANGA')).slice(0, 38),
        releaseYear: detail.seasonYear ? String(detail.seasonYear) : prev.releaseYear,
        season: detail.season || prev.season,
        genresCsv: detail.genres.slice(0, 12).join(', '),
        studiosCsv: (detail.studios || []).slice(0, 10).join(', '),
        episodeCount: detail.episodes || prev.episodeCount,
        chapterCount: detail.chapters || prev.chapterCount,
      }));
      notifySuccess(`Imported metadata for "${detail.title}" from catalog.`);
    } catch (err) {
      notifyError(err instanceof Error ? err.message : 'Unable to import catalog metadata.');
    } finally {
      setImportingCatalog(false);
    }
  };

  const handleSaveTitle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || savingTitle) return;
    if (!canManageCatalog) {
      notifyError('Only ADMIN or SUPER_ADMIN roles can create or modify CMS titles.');
      return;
    }
    if (
      form.status === 'PUBLISHED' &&
      (!form.rightsDocumented || form.rightsHolder.trim().length < 2)
    ) {
      notifyError(
        'Cannot publish media without documented distribution rights and a named rights holder.'
      );
      return;
    }

    const titleKey = (
      form.id ||
      `${mediaType.toLowerCase()}_${Date.now()}_${form.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .slice(0, 24)}`
    ).replace(/[^a-zA-Z0-9_-]/g, '_');

    const genres = form.genresCsv
      .split(',')
      .map((s) => s.trim().slice(0, 38))
      .filter(Boolean)
      .slice(0, 12);
    const studios = form.studiosCsv
      .split(',')
      .map((s) => s.trim().slice(0, 75))
      .filter(Boolean)
      .slice(0, 12);

    const anilistInt = Number(form.anilistId);
    const yearInt = Number(form.releaseYear);

    const basePayload = {
      mediaType,
      title: form.title.trim().slice(0, 195),
      synopsis: (form.synopsis.trim() || 'Catalogue entry awaiting full synopsis.').slice(0, 1950),
      coverImage: form.coverImage.trim().slice(0, 490),
      format: (form.format.trim() || (isAnime ? 'TV' : 'MANGA')).slice(0, 38),
      genres,
      studios,
      status: form.status,
      rightsDocumented: form.rightsDocumented,
      rightsHolder: form.rightsHolder.trim().slice(0, 155),
      accessTier: form.accessTier,
      episodeCount: Math.max(0, Math.min(10000, Number(form.episodeCount) || 0)),
      chapterCount: Math.max(0, Math.min(10000, Number(form.chapterCount) || 0)),
      updatedByUid: firebaseUser.uid,
      updatedAt: serverTimestamp(),
    };

    const hasAnilist = Number.isInteger(anilistInt) && anilistInt > 0;
    const hasYear = Number.isInteger(yearInt) && yearInt >= 1900 && yearInt <= 2035;

    setSavingTitle(true);
    try {
      if (isEditingExisting) {
        await updateDoc(doc(db, 'catalogTitles', titleKey), {
          ...basePayload,
          anilistId: hasAnilist ? anilistInt : deleteField(),
          titleRomaji: form.titleRomaji.trim() ? form.titleRomaji.trim().slice(0, 195) : deleteField(),
          bannerImage: form.bannerImage.trim() ? form.bannerImage.trim().slice(0, 490) : deleteField(),
          releaseYear: hasYear ? yearInt : deleteField(),
          season: form.season.trim() ? form.season.trim().slice(0, 18) : deleteField(),
          rightsNotes: form.rightsNotes.trim() ? form.rightsNotes.trim().slice(0, 390) : deleteField(),
        });
        await recordAudit(`CMS_UPDATE_${mediaType}`, `catalogTitles/${titleKey}`);
        notifySuccess(`Updated ${form.title}.`);
      } else {
        await setDoc(doc(db, 'catalogTitles', titleKey), {
          ...basePayload,
          ...(hasAnilist ? { anilistId: anilistInt } : {}),
          ...(form.titleRomaji.trim() ? { titleRomaji: form.titleRomaji.trim().slice(0, 195) } : {}),
          ...(form.bannerImage.trim() ? { bannerImage: form.bannerImage.trim().slice(0, 490) } : {}),
          ...(hasYear ? { releaseYear: yearInt } : {}),
          ...(form.season.trim() ? { season: form.season.trim().slice(0, 18) } : {}),
          ...(form.rightsNotes.trim() ? { rightsNotes: form.rightsNotes.trim().slice(0, 390) } : {}),
          createdAt: serverTimestamp(),
        });
        await recordAudit(`CMS_CREATE_${mediaType}`, `catalogTitles/${titleKey}`);
        notifySuccess(`Added ${form.title} to CMS.`);
      }

      if (hasAnilist) {
        const mediaKey = `${mediaType}_${anilistInt}`;
        const nextOverrides = { ...contentAccessMap, [mediaKey]: form.accessTier };
        await setDoc(doc(db, 'systemConfig', 'contentAccess'), {
          overridesJson: JSON.stringify(nextOverrides),
          updatedByUid: firebaseUser.uid,
          updatedAt: serverTimestamp(),
        });
        const token = await getIdToken();
        if (token) {
          await fetch('/api/admin/subscriptions/content-access', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ mediaKey, accessTier: form.accessTier }),
          }).catch(() => {});
        }
      }
      setEditorOpen(false);
    } catch (err) {
      notifyError(err instanceof Error ? err.message : `Unable to save ${form.title}.`);
      handleFirestoreError(
        err,
        isEditingExisting ? OperationType.UPDATE : OperationType.CREATE,
        `catalogTitles/${titleKey}`
      );
    } finally {
      setSavingTitle(false);
    }
  };

  const togglePublishStatus = (item: CatalogTitleDoc) => {
    if (!firebaseUser) return;
    if (!canManageCatalog) {
      notifyError('Only ADMIN or SUPER_ADMIN roles can publish or unpublish titles.');
      return;
    }
    const nextStatus = item.status === 'PUBLISHED' ? 'UNPUBLISHED' : 'PUBLISHED';
    if (nextStatus === 'PUBLISHED' && (!item.rightsDocumented || item.rightsHolder.trim().length < 2)) {
      notifyError(
        `Cannot publish "${item.title}" until distribution rights are documented and a rights holder is recorded.`
      );
      return;
    }
    setConfirmState({
      title: nextStatus === 'PUBLISHED' ? `Publish ${item.title}?` : `Unpublish ${item.title}?`,
      message:
        nextStatus === 'PUBLISHED'
          ? `Distribution rights verified under "${item.rightsHolder}". Confirm publication of this title?`
          : `Unpublishing removes "${item.title}" from active publication without deleting its records.`,
      confirmLabel: nextStatus === 'PUBLISHED' ? 'Publish Title' : 'Unpublish Title',
      onConfirm: async () => {
        try {
          await updateDoc(doc(db, 'catalogTitles', item.id), {
            status: nextStatus,
            updatedByUid: firebaseUser.uid,
            updatedAt: serverTimestamp(),
          });
          await recordAudit(`CMS_${nextStatus}_${mediaType}`, `catalogTitles/${item.id}`);
          notifySuccess(`${item.title} is now ${nextStatus}.`);
        } catch (err) {
          notifyError(err instanceof Error ? err.message : `Unable to update status for "${item.title}".`);
          handleFirestoreError(err, OperationType.UPDATE, `catalogTitles/${item.id}`);
        }
      },
    });
  };

  const handleDeleteTitle = (item: CatalogTitleDoc) => {
    if (!canManageCatalog) {
      notifyError('Only ADMIN or SUPER_ADMIN roles can delete CMS titles.');
      return;
    }
    setConfirmState({
      title: `Delete "${item.title}"?`,
      message: 'This permanently deletes the CMS title record. Documented rights audit history remains in Audit Logs.',
      danger: true,
      confirmLabel: 'Delete Title',
      onConfirm: async () => {
        try {
          await deleteDoc(doc(db, 'catalogTitles', item.id));
          if (unitsModalTitleId === item.id) {
            setUnitsModalTitleId(null);
          }
          await recordAudit(`CMS_DELETE_${mediaType}`, `catalogTitles/${item.id} (${item.title})`);
          notifySuccess(`Deleted "${item.title}" from CMS.`);
        } catch (err) {
          notifyError(err instanceof Error ? err.message : `Unable to delete "${item.title}".`);
          handleFirestoreError(err, OperationType.DELETE, `catalogTitles/${item.id}`);
        }
      },
    });
  };

  const handleAddUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!unitsModalTitle || !unitTitle.trim() || savingUnit) return;
    if (!canManageCatalog) {
      notifyError('Only ADMIN or SUPER_ADMIN roles can manage units.');
      return;
    }
    const uType = isAnime ? 'EPISODE' : 'CHAPTER';
    const unitId = `${uType.toLowerCase()}_${unitNumber}_${Date.now().toString(36)}`;
    setSavingUnit(true);
    try {
      await setDoc(doc(db, 'catalogTitles', unitsModalTitle.id, 'units', unitId), {
        titleKey: unitsModalTitle.id,
        unitType: uType,
        unitNumber: Math.max(1, Math.min(10000, Number(unitNumber) || 1)),
        title: unitTitle.trim().slice(0, 155),
        ...(unitSynopsis.trim() ? { synopsis: unitSynopsis.trim().slice(0, 490) } : {}),
        durationOrPages: Math.max(0, Math.min(5000, Number(unitDurationOrPages) || 0)),
        ...(unitAssetRef.trim() ? { assetReference: unitAssetRef.trim().slice(0, 490) } : {}),
        status: unitStatus,
        published: unitPublished && unitsModalTitle.rightsDocumented,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await recordAudit(
        `CMS_ADD_${uType}`,
        `catalogTitles/${unitsModalTitle.id}/units/${unitId}`
      );
      notifySuccess(`Added ${unitLabel} ${unitNumber} to ${unitsModalTitle.title}.`);
      setUnitNumber((n) => n + 1);
      setUnitTitle('');
      setUnitSynopsis('');
      setUnitAssetRef('');
    } catch (err) {
      notifyError(err instanceof Error ? err.message : `Unable to add ${unitLabel.toLowerCase()}.`);
      handleFirestoreError(
        err,
        OperationType.CREATE,
        `catalogTitles/${unitsModalTitle.id}/units/${unitId}`
      );
    } finally {
      setSavingUnit(false);
    }
  };

  const activeUnits = unitsModalTitle ? catalogUnitsByTitle[unitsModalTitle.id] || [] : [];

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="bg-[#101018] border border-white/[0.08] rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative w-64">
            <Search className="w-3.5 h-3.5 text-[#A1A1AA] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder={`Search ${isAnime ? 'anime' : 'manga'}, genre, rights holder...`}
              className="w-full pl-8 pr-3 py-2 text-xs bg-[#171720] border border-white/10 rounded-lg text-[#F5F5F7] focus:outline-none focus:border-[#E21B3C]"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as typeof statusFilter);
              setPage(1);
            }}
            className="bg-[#171720] border border-white/10 rounded-lg px-3 py-2 text-xs text-[#F5F5F7]"
          >
            <option value="ALL">All Statuses</option>
            <option value="PUBLISHED">PUBLISHED</option>
            <option value="DRAFT">DRAFT</option>
            <option value="UNPUBLISHED">UNPUBLISHED</option>
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            className="bg-[#171720] border border-white/10 rounded-lg px-3 py-2 text-xs text-[#F5F5F7]"
          >
            <option value="UPDATED">Sort: Recently Updated</option>
            <option value="TITLE">Sort: Title A-Z</option>
            <option value="UNITS">Sort: {unitLabel}s Count</option>
          </select>
        </div>

        <button
          type="button"
          disabled={!canManageCatalog}
          onClick={openNewTitle}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#B11226] hover:bg-[#E21B3C] disabled:opacity-40 text-xs font-medium text-[#F5F5F7] whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          Add {isAnime ? 'Anime' : 'Manga'} Title
        </button>
      </div>

      {/* Policy Reminder */}
      <div className="bg-[#101018] border border-white/[0.06] rounded-xl px-4 py-3 flex items-center gap-2.5 text-xs text-[#A1A1AA]">
        <Lock className="w-4 h-4 text-[#FF3655] shrink-0" />
        <span>
          Rights Policy Enforced: Publishing a title requires documented distribution rights and an identified rights holder (enforced in UI & Firestore Security Rules).
        </span>
      </div>

      {/* Table */}
      <section className="bg-[#101018] border border-white/[0.08] rounded-xl p-6 space-y-4">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-white/10 text-[#A1A1AA]">
                <th className="py-2.5 pr-4">Title</th>
                <th className="py-2.5 pr-4">Format & Release</th>
                <th className="py-2.5 pr-4">Access Tier</th>
                <th className="py-2.5 pr-4">Distribution Rights</th>
                <th className="py-2.5 pr-4 text-right">{unitLabel}s</th>
                <th className="py-2.5 pr-4">Status</th>
                <th className="py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {paged.map((item) => {
                const unitsCount = (catalogUnitsByTitle[item.id] || []).length;
                const displayCount = Math.max(
                  unitsCount,
                  isAnime ? item.episodeCount : item.chapterCount
                );
                return (
                  <tr key={item.id} className="hover:bg-[#171720]/40">
                    <td className="py-3 pr-4">
                      <div className="flex items-center gap-3">
                        {item.coverImage ? (
                          <img
                            src={item.coverImage}
                            alt={item.title}
                            referrerPolicy="no-referrer"
                            className="w-9 h-12 rounded object-cover bg-[#171720] shrink-0"
                          />
                        ) : (
                          <div className="w-9 h-12 rounded bg-[#171720] flex items-center justify-center shrink-0">
                            {isAnime ? (
                              <Film className="w-4 h-4 text-[#A1A1AA]" />
                            ) : (
                              <BookOpen className="w-4 h-4 text-[#A1A1AA]" />
                            )}
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="font-medium text-[#F5F5F7] truncate max-w-[220px]">
                            {item.title}
                          </p>
                          <p className="text-[11px] text-[#A1A1AA] truncate max-w-[220px]">
                            {item.genres.slice(0, 3).join(' · ') || 'No genres'}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 pr-4 text-[#A1A1AA] tabular-nums">
                      {item.format} · {item.releaseYear || 'TBD'}
                    </td>
                    <td className="py-3 pr-4 font-mono text-[11px] text-[#F5F5F7]">
                      {normalizePlanTier(
                        (item.anilistId ? contentAccessMap[`${mediaType}_${item.anilistId}`] : undefined) ||
                          item.accessTier ||
                          'FREE'
                      )}
                    </td>
                    <td className="py-3 pr-4">
                      {item.rightsDocumented ? (
                        <span className="text-emerald-400 inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {item.rightsHolder}
                        </span>
                      ) : (
                        <span className="text-[#FF3655]">Unverified Rights</span>
                      )}
                    </td>
                    <td className="py-3 pr-4 text-right font-mono tabular-nums text-[#F5F5F7]">
                      {displayCount} ({unitsCount} CMS)
                    </td>
                    <td className="py-3 pr-4 font-mono">
                      <span
                        className={
                          item.status === 'PUBLISHED' ? 'text-emerald-400' : 'text-[#A1A1AA]'
                        }
                      >
                        {item.status}
                      </span>
                    </td>
                    <td className="py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setUnitsModalTitleId(item.id);
                            setUnitNumber((catalogUnitsByTitle[item.id] || []).length + 1);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#171720] border border-white/10 text-[#F5F5F7] hover:border-[#E21B3C] whitespace-nowrap"
                        >
                          <Layers className="w-3 h-3" />
                          {unitLabel}s
                        </button>
                        <button
                          type="button"
                          disabled={!canManageCatalog}
                          onClick={() => openEditTitle(item)}
                          className="p-1.5 rounded bg-[#171720] border border-white/10 text-[#F5F5F7] disabled:opacity-40"
                          aria-label={`Edit ${item.title}`}
                        >
                          <Edit3 className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          disabled={!canManageCatalog}
                          onClick={() => togglePublishStatus(item)}
                          className={`px-2.5 py-1 rounded text-xs font-medium whitespace-nowrap disabled:opacity-40 ${
                            item.status === 'PUBLISHED'
                              ? 'bg-[#171720] border border-white/10 text-[#A1A1AA] hover:text-[#F5F5F7]'
                              : 'bg-[#B11226] hover:bg-[#E21B3C] text-[#F5F5F7]'
                          }`}
                        >
                          {item.status === 'PUBLISHED' ? 'Unpublish' : 'Publish'}
                        </button>
                        <button
                          type="button"
                          disabled={!canManageCatalog}
                          onClick={() => handleDeleteTitle(item)}
                          className="p-1.5 rounded bg-[#230910] border border-[#E21B3C]/40 text-[#FF3655] disabled:opacity-40"
                          aria-label={`Delete ${item.title}`}
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {paged.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-[#A1A1AA]">
                    No {isAnime ? 'anime' : 'manga'} CMS titles match your filter. Click “Add {isAnime ? 'Anime' : 'Manga'} Title” or import by Catalog ID.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div className="flex items-center justify-between pt-2 border-t border-white/[0.06] text-xs text-[#A1A1AA]">
            <span className="tabular-nums">
              Page {currentPage} of {totalPages} ({filtered.length} titles)
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1 rounded bg-[#171720] border border-white/10 disabled:opacity-40"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={currentPage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="px-3 py-1 rounded bg-[#171720] border border-white/10 disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Add / Edit Title Modal */}
      {editorOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 overflow-y-auto">
          <div className="w-full max-w-2xl bg-[#101018] border border-white/15 rounded-xl p-6 space-y-4 my-8">
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
              <h3 className="font-display text-lg font-bold text-[#F5F5F7]">
                {isEditingExisting ? `Edit ${form.title}` : `New ${isAnime ? 'Anime' : 'Manga'} CMS Title`}
              </h3>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="text-[#A1A1AA] hover:text-[#F5F5F7]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Catalog Metadata Import Helper */}
            <div className="bg-[#171720] border border-white/[0.07] rounded-lg p-3 flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={form.anilistId}
                onChange={(e) => setForm({ ...form, anilistId: e.target.value })}
                placeholder="Catalog numeric ID (e.g. 154587)"
                className="flex-1 min-w-[180px] bg-[#08080D] border border-white/10 rounded px-3 py-1.5 text-xs text-[#F5F5F7]"
              />
              <button
                type="button"
                disabled={importingCatalog}
                onClick={() => void handleImportCatalog()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#B11226] hover:bg-[#E21B3C] text-xs font-medium text-[#F5F5F7] disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" />
                {importingCatalog ? 'Importing...' : 'Import Catalog Metadata'}
              </button>
            </div>

            <form onSubmit={handleSaveTitle} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[#A1A1AA] mb-1">Official Title *</label>
                  <input
                    type="text"
                    required
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                    className="w-full bg-[#171720] border border-white/10 rounded-lg px-3 py-2 text-[#F5F5F7]"
                  />
                </div>
                <div>
                  <label className="block text-[#A1A1AA] mb-1">Romaji Title</label>
                  <input
                    type="text"
                    value={form.titleRomaji}
                    onChange={(e) => setForm({ ...form, titleRomaji: e.target.value })}
                    className="w-full bg-[#171720] border border-white/10 rounded-lg px-3 py-2 text-[#F5F5F7]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[#A1A1AA] mb-1">Synopsis *</label>
                <textarea
                  rows={3}
                  required
                  value={form.synopsis}
                  onChange={(e) => setForm({ ...form, synopsis: e.target.value })}
                  className="w-full bg-[#171720] border border-white/10 rounded-lg px-3 py-2 text-[#F5F5F7]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[#A1A1AA] mb-1">Promotional Cover Image URL</label>
                  <input
                    type="text"
                    value={form.coverImage}
                    onChange={(e) => setForm({ ...form, coverImage: e.target.value })}
                    placeholder="https://... or /api/media/asset?t=..."
                    className="w-full bg-[#171720] border border-white/10 rounded-lg px-3 py-2 text-[#F5F5F7]"
                  />
                </div>
                <div>
                  <label className="block text-[#A1A1AA] mb-1">Banner Image URL</label>
                  <input
                    type="text"
                    value={form.bannerImage}
                    onChange={(e) => setForm({ ...form, bannerImage: e.target.value })}
                    placeholder="https://... or /api/media/asset?t=..."
                    className="w-full bg-[#171720] border border-white/10 rounded-lg px-3 py-2 text-[#F5F5F7]"
                  />
                </div>
              </div>

              {(form.coverImage.trim() || form.bannerImage.trim()) && (
                <div className="flex items-center gap-3 bg-[#171720] border border-white/[0.06] rounded-lg p-2.5">
                  {form.coverImage.trim() && (
                    <img
                      src={form.coverImage.trim()}
                      alt="Cover preview"
                      referrerPolicy="no-referrer"
                      className="w-10 h-14 rounded object-cover bg-[#08080D] shrink-0"
                    />
                  )}
                  {form.bannerImage.trim() && (
                    <img
                      src={form.bannerImage.trim()}
                      alt="Banner preview"
                      referrerPolicy="no-referrer"
                      className="h-14 flex-1 rounded object-cover bg-[#08080D]"
                    />
                  )}
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[#A1A1AA] mb-1">Format</label>
                  <input
                    type="text"
                    value={form.format}
                    onChange={(e) => setForm({ ...form, format: e.target.value })}
                    className="w-full bg-[#171720] border border-white/10 rounded-lg px-3 py-2 text-[#F5F5F7]"
                  />
                </div>
                <div>
                  <label className="block text-[#A1A1AA] mb-1">Release Year</label>
                  <input
                    type="number"
                    value={form.releaseYear}
                    onChange={(e) => setForm({ ...form, releaseYear: e.target.value })}
                    className="w-full bg-[#171720] border border-white/10 rounded-lg px-3 py-2 text-[#F5F5F7]"
                  />
                </div>
                <div>
                  <label className="block text-[#A1A1AA] mb-1">Season</label>
                  <input
                    type="text"
                    value={form.season}
                    onChange={(e) => setForm({ ...form, season: e.target.value })}
                    placeholder="SPRING / FALL"
                    className="w-full bg-[#171720] border border-white/10 rounded-lg px-3 py-2 text-[#F5F5F7]"
                  />
                </div>
                <div>
                  <label className="block text-[#A1A1AA] mb-1">
                    {isAnime ? 'Episode Count' : 'Chapter Count'}
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={isAnime ? form.episodeCount : form.chapterCount}
                    onChange={(e) =>
                      setForm(
                        isAnime
                          ? { ...form, episodeCount: Number(e.target.value) }
                          : { ...form, chapterCount: Number(e.target.value) }
                      )
                    }
                    className="w-full bg-[#171720] border border-white/10 rounded-lg px-3 py-2 text-[#F5F5F7]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[#A1A1AA] mb-1">Genres (comma-separated)</label>
                  <input
                    type="text"
                    value={form.genresCsv}
                    onChange={(e) => setForm({ ...form, genresCsv: e.target.value })}
                    placeholder="Action, Drama, Fantasy"
                    className="w-full bg-[#171720] border border-white/10 rounded-lg px-3 py-2 text-[#F5F5F7]"
                  />
                </div>
                <div>
                  <label className="block text-[#A1A1AA] mb-1">
                    {isAnime ? 'Studios (comma-separated)' : 'Authors / Publishers'}
                  </label>
                  <input
                    type="text"
                    value={form.studiosCsv}
                    onChange={(e) => setForm({ ...form, studiosCsv: e.target.value })}
                    placeholder={isAnime ? 'Madhouse, Bones' : 'Shueisha'}
                    className="w-full bg-[#171720] border border-white/10 rounded-lg px-3 py-2 text-[#F5F5F7]"
                  />
                </div>
              </div>

              {/* Distribution Rights Verification */}
              <div className="bg-[#171720] border border-white/[0.08] rounded-lg p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-2 font-medium text-[#F5F5F7] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.rightsDocumented}
                      onChange={(e) => setForm({ ...form, rightsDocumented: e.target.checked })}
                      className="accent-[#E21B3C]"
                    />
                    Documented Distribution Rights Verified
                  </label>
                  <div className="flex items-center gap-2">
                    <select
                      aria-label="Required Membership Tier"
                      value={form.accessTier}
                      onChange={(e) => setForm({ ...form, accessTier: e.target.value as PlanTier })}
                      className="bg-[#101018] border border-white/10 rounded px-2.5 py-1 text-xs text-[#F5F5F7]"
                    >
                      <option value="FREE">Access: FREE</option>
                      <option value="BASIC">Access: BASIC</option>
                      <option value="PREMIUM">Access: PREMIUM</option>
                      <option value="ULTIMATE">Access: ULTIMATE</option>
                    </select>
                    <select
                      value={form.status}
                      onChange={(e) =>
                        setForm({ ...form, status: e.target.value as CatalogTitleDoc['status'] })
                      }
                      className="bg-[#101018] border border-white/10 rounded px-2.5 py-1 text-xs text-[#F5F5F7]"
                    >
                      <option value="DRAFT">DRAFT</option>
                      <option value="PUBLISHED">PUBLISHED</option>
                      <option value="UNPUBLISHED">UNPUBLISHED</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    value={form.rightsHolder}
                    onChange={(e) => setForm({ ...form, rightsHolder: e.target.value })}
                    placeholder="Rights Holder / Licensor (required to publish)"
                    className="bg-[#08080D] border border-white/10 rounded px-3 py-1.5 text-[#F5F5F7]"
                  />
                  <input
                    type="text"
                    value={form.rightsNotes}
                    onChange={(e) => setForm({ ...form, rightsNotes: e.target.value })}
                    placeholder="License territory / contract ref (optional)"
                    className="bg-[#08080D] border border-white/10 rounded px-3 py-1.5 text-[#F5F5F7]"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setEditorOpen(false)}
                  className="px-4 py-2 rounded-lg bg-[#171720] border border-white/10 text-[#A1A1AA]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingTitle}
                  className="px-4 py-2 rounded-lg bg-[#B11226] hover:bg-[#E21B3C] font-medium text-[#F5F5F7] disabled:opacity-50"
                >
                  {savingTitle ? 'Saving...' : isEditingExisting ? 'Save Changes' : 'Create Title'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Units (Episodes / Chapters) Manager Modal */}
      {unitsModalTitle && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 overflow-y-auto">
          <div className="w-full max-w-2xl bg-[#101018] border border-white/15 rounded-xl p-6 space-y-4 my-8">
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
              <div>
                <h3 className="font-display text-lg font-bold text-[#F5F5F7]">
                  {unitsModalTitle.title} · {unitLabel}s ({activeUnits.length})
                </h3>
                <p className="text-xs text-[#A1A1AA]">
                  Rights Status: {unitsModalTitle.rightsDocumented ? `Verified (${unitsModalTitle.rightsHolder})` : 'Unverified — publishing disabled'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setUnitsModalTitleId(null)}
                className="text-[#A1A1AA] hover:text-[#F5F5F7]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddUnit} className="bg-[#171720] border border-white/[0.07] rounded-lg p-4 space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                <div>
                  <label className="block text-[#A1A1AA] mb-1">{unitLabel} #</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={unitNumber}
                    onChange={(e) => setUnitNumber(Number(e.target.value))}
                    className="w-full bg-[#08080D] border border-white/10 rounded px-2.5 py-1.5 text-[#F5F5F7]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[#A1A1AA] mb-1">{unitLabel} Title *</label>
                  <input
                    type="text"
                    required
                    value={unitTitle}
                    onChange={(e) => setUnitTitle(e.target.value)}
                    placeholder={`e.g. ${unitLabel} 1`}
                    className="w-full bg-[#08080D] border border-white/10 rounded px-2.5 py-1.5 text-[#F5F5F7]"
                  />
                </div>
                <div>
                  <label className="block text-[#A1A1AA] mb-1">
                    {isAnime ? 'Minutes' : 'Pages Count'}
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={unitDurationOrPages}
                    onChange={(e) => setUnitDurationOrPages(Number(e.target.value))}
                    className="w-full bg-[#08080D] border border-white/10 rounded px-2.5 py-1.5 text-[#F5F5F7]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  type="text"
                  value={unitAssetRef}
                  onChange={(e) => setUnitAssetRef(e.target.value)}
                  placeholder="Authorized asset ID / manifest ref (optional)"
                  className="sm:col-span-2 bg-[#08080D] border border-white/10 rounded px-2.5 py-1.5 text-[#F5F5F7]"
                />
                <select
                  value={unitStatus}
                  onChange={(e) => setUnitStatus(e.target.value as CatalogUnitDoc['status'])}
                  className="bg-[#08080D] border border-white/10 rounded px-2.5 py-1.5 text-[#F5F5F7]"
                >
                  <option value="DRAFT">DRAFT</option>
                  <option value="PROCESSING">PROCESSING</option>
                  <option value="READY">READY</option>
                  <option value="FAILED">FAILED</option>
                  <option value="PUBLISHED">PUBLISHED</option>
                </select>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 text-[#A1A1AA]">
                  <input
                    type="checkbox"
                    disabled={!unitsModalTitle.rightsDocumented}
                    checked={unitPublished && unitsModalTitle.rightsDocumented}
                    onChange={(e) => setUnitPublished(e.target.checked)}
                    className="accent-[#E21B3C]"
                  />
                  Mark as Published (requires verified title rights)
                </label>
                <button
                  type="submit"
                  disabled={!canManageCatalog || savingUnit}
                  className="px-3.5 py-1.5 rounded bg-[#B11226] hover:bg-[#E21B3C] disabled:opacity-40 font-medium text-[#F5F5F7]"
                >
                  {savingUnit ? 'Adding...' : `Add ${unitLabel}`}
                </button>
              </div>
            </form>

            <div className="max-h-64 overflow-y-auto divide-y divide-white/[0.06]">
              {activeUnits.map((unit) => (
                <div key={unit.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <p className="font-medium text-[#F5F5F7]">
                      #{unit.unitNumber} · {unit.title}
                    </p>
                    <p className="text-[11px] text-[#A1A1AA] font-mono tabular-nums">
                      {unit.durationOrPages} {isAnime ? 'min' : 'pages'} · {unit.status} ·{' '}
                      {unit.published ? 'Published' : 'Unpublished'} · {formatTs(unit.updatedAt)}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <select
                      aria-label={`Status for ${unit.title}`}
                      disabled={!canManageCatalog || busyUnitId === unit.id}
                      value={unit.status}
                      onChange={async (e) => {
                        const nextStatus = e.target.value as CatalogUnitDoc['status'];
                        if (nextStatus === 'PUBLISHED' && !unitsModalTitle.rightsDocumented) {
                          notifyError('Verify title distribution rights before setting status to PUBLISHED.');
                          return;
                        }
                        setBusyUnitId(unit.id);
                        try {
                          await updateDoc(
                            doc(db, 'catalogTitles', unitsModalTitle.id, 'units', unit.id),
                            {
                              status: nextStatus,
                              published: nextStatus === 'PUBLISHED',
                              updatedAt: serverTimestamp(),
                            }
                          );
                          await recordAudit(
                            `CMS_UNIT_${nextStatus}`,
                            `catalogTitles/${unitsModalTitle.id}/units/${unit.id}`
                          );
                          notifySuccess(`Updated ${unitLabel} #${unit.unitNumber} to ${nextStatus}.`);
                        } catch (err) {
                          notifyError(err instanceof Error ? err.message : `Unable to update ${unitLabel.toLowerCase()} status.`);
                          handleFirestoreError(
                            err,
                            OperationType.UPDATE,
                            `catalogTitles/${unitsModalTitle.id}/units/${unit.id}`
                          );
                        } finally {
                          setBusyUnitId(null);
                        }
                      }}
                      className="bg-[#171720] border border-white/10 rounded px-2 py-1 text-[11px] font-mono text-[#F5F5F7] disabled:opacity-40"
                    >
                      <option value="DRAFT">DRAFT</option>
                      <option value="PROCESSING">PROCESSING</option>
                      <option value="READY">READY</option>
                      <option value="FAILED">FAILED</option>
                      <option value="PUBLISHED">PUBLISHED</option>
                    </select>
                    <button
                      type="button"
                      disabled={!canManageCatalog || busyUnitId === unit.id}
                      onClick={async () => {
                        if (!unitsModalTitle.rightsDocumented && !unit.published) {
                          notifyError('Verify title distribution rights before publishing units.');
                          return;
                        }
                        const nextPublished = !unit.published;
                        setBusyUnitId(unit.id);
                        try {
                          await updateDoc(
                            doc(db, 'catalogTitles', unitsModalTitle.id, 'units', unit.id),
                            {
                              published: nextPublished,
                              status: nextPublished ? 'PUBLISHED' : 'READY',
                              updatedAt: serverTimestamp(),
                            }
                          );
                          await recordAudit(
                            nextPublished ? 'CMS_UNIT_PUBLISHED' : 'CMS_UNIT_UNPUBLISHED',
                            `catalogTitles/${unitsModalTitle.id}/units/${unit.id}`
                          );
                          notifySuccess(
                            `${unitLabel} #${unit.unitNumber} ${nextPublished ? 'published' : 'unpublished'}.`
                          );
                        } catch (err) {
                          notifyError(
                            err instanceof Error ? err.message : `Unable to toggle publication for ${unitLabel.toLowerCase()}.`
                          );
                          handleFirestoreError(
                            err,
                            OperationType.UPDATE,
                            `catalogTitles/${unitsModalTitle.id}/units/${unit.id}`
                          );
                        } finally {
                          setBusyUnitId(null);
                        }
                      }}
                      className="px-2.5 py-1 rounded bg-[#171720] border border-white/10 text-[#F5F5F7] disabled:opacity-40"
                    >
                      {unit.published ? 'Unpublish' : 'Publish'}
                    </button>
                    <button
                      type="button"
                      disabled={!canManageCatalog || busyUnitId === unit.id}
                      onClick={async () => {
                        setBusyUnitId(unit.id);
                        try {
                          await deleteDoc(
                            doc(db, 'catalogTitles', unitsModalTitle.id, 'units', unit.id)
                          );
                          await recordAudit(
                            `CMS_UNIT_DELETED`,
                            `catalogTitles/${unitsModalTitle.id}/units/${unit.id}`
                          );
                          notifySuccess(`Deleted ${unitLabel} #${unit.unitNumber}.`);
                        } catch (err) {
                          notifyError(err instanceof Error ? err.message : `Unable to delete ${unitLabel.toLowerCase()}.`);
                          handleFirestoreError(
                            err,
                            OperationType.DELETE,
                            `catalogTitles/${unitsModalTitle.id}/units/${unit.id}`
                          );
                        } finally {
                          setBusyUnitId(null);
                        }
                      }}
                      className="p-1.5 rounded bg-[#230910] border border-[#E21B3C]/40 text-[#FF3655] disabled:opacity-40"
                      aria-label={`Delete unit ${unit.unitNumber}`}
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ))}
              {activeUnits.length === 0 && (
                <p className="py-6 text-center text-xs text-[#A1A1AA]">
                  No {unitLabel.toLowerCase()} records added for this title yet.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmState)}
        title={confirmState?.title || ''}
        message={confirmState?.message || ''}
        danger={confirmState?.danger}
        confirmLabel={confirmState?.confirmLabel || 'Confirm'}
        onConfirm={async () => {
          if (!confirmState) return;
          try {
            await confirmState.onConfirm();
          } finally {
            setConfirmState(null);
          }
        }}
        onCancel={() => setConfirmState(null)}
      />
    </div>
  );
}
