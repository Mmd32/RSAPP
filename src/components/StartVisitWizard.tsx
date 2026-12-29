import { CodeText } from './ui/CodeText';
import React, { useState, useMemo, useEffect, useRef, Suspense } from 'react';

const MallMapPicker = React.lazy(() =>
  import('./MallMapPicker').then((m) => ({ default: m.MallMapPicker }))
);
import {
  AssessmentType,
  BusinessTypeCode,
  FbService,
  FbType,
  LocationContextCode,
  MallLocationType,
  MallTypeCode,
  StoreAttributes,
  Indicator,
  VisitSession,
  AssessmentProfile,
  SavedStoreDirectoryItem,
} from '../types';
import { FB_OUTDOOR_TOPIC, generateDynamicChecklistWithAudit } from '../engine/ruleEngine';
import { StoreService } from '../services/storeService';
import {
  Store,
  Building,
  Building2,
  Landmark,
  Globe,
  Sparkles,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Camera,
  Clock,
  ShieldCheck,
  Search,
  Check,
  Trash2,
  Plus,
  BookmarkCheck,
  MapPin,
  Map as MapIcon,
  Navigation,
  Route,
  Loader2,
  RefreshCw,
  ExternalLink,
  Tag,
  Sliders,
  Shirt,
  ShoppingBag,
  Gem,
  ShoppingCart,
  UtensilsCrossed,
  Hammer,
  Sofa,
  Smartphone,
  Gamepad2,
  Dumbbell,
  Handshake,
} from 'lucide-react';
import { faDigits, profileLabel } from '../utils/format';
import { FB_FORMATS, FB_OUTDOOR, FB_SERVICES, FB_TYPES, describeStoreFormat, sectorHasFormatWorkbooks, storeFormatsFor } from '../data/storeFormats';
import { BrandService, type Brand } from '../services/brandService';
import { nameKey } from '../engine/frModel';
import { PHOTOS_REQUIRED } from '../config/policy';

interface StartVisitWizardProps {
  allIndicators: Indicator[];
  onStartVisit: (session: VisitSession) => void;
  onCancel?: () => void;
  /** Recorded as the evaluator of the new visit. */
  currentUserName?: string;
  /** Registered brands: a visit is for one of them, or for a brand defined right here. */
  brands?: Brand[];
  onBrandsChanged?: () => Promise<void>;
  /** A branch chosen elsewhere (brand manager, business report) to start a visit for. */
  preset?: { brandName: string; branchName: string } | null;
  onPresetUsed?: () => void;
}

export const StartVisitWizard: React.FC<StartVisitWizardProps> = ({
  allIndicators,
  onStartVisit,
  onCancel,
  currentUserName,
  brands = [],
  onBrandsChanged,
  preset,
  onPresetUsed,
}) => {
  const [step, setStep] = useState<number>(1);
  const [wizardMode, setWizardMode] = useState<'DIRECTORY' | 'MANUAL'>('DIRECTORY');

  // Store Directory State
  const [savedStores, setSavedStores] = useState<SavedStoreDirectoryItem[]>([]);
  const [storeSearchQuery, setStoreSearchQuery] = useState('');
  const [saveToDirectory, setSaveToDirectory] = useState<boolean>(true);
  const [selectedStoreId, setSelectedStoreId] = useState<string | null>(null);

  // Load saved stores from local cache & server
  useEffect(() => {
    StoreService.getAllStores().then((stores) => {
      setSavedStores(stores);
      if (stores.length === 0) {
        setWizardMode('MANUAL');
      }
    });
  }, []);

  // Wizard fields state
  const [assessmentType, setAssessmentType] = useState<AssessmentType>('STORE');
  const [brandName, setBrandName] = useState('');
  const [newBrand, setNewBrand] = useState('');
  const [brandBusy, setBrandBusy] = useState(false);
  const [brandError, setBrandError] = useState<string | null>(null);
  const [branchName, setBranchName] = useState('');
  // MALL-only: allow registering a mall that has no branches
  const MALL_NO_BRANCH_LABEL = 'بدون شعبه';
  const [mallNoBranch, setMallNoBranch] = useState(false);
  // MALL-only location capture state (address + optional GPS coordinates)
  const [mallAddress, setMallAddress] = useState('');
  const [mallCoords, setMallCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [locationStatus, setLocationStatus] = useState<'idle' | 'locating' | 'ready' | 'error'>('idle');
  const [locationError, setLocationError] = useState<string | null>(null);
  const [mapPickerOpen, setMapPickerOpen] = useState(false);
  const autoLocateTriggeredRef = useRef(false);
  const locateReqIdRef = useRef(0);
  const locateWatchdogRef = useRef<number | null>(null);
  const manualAddressEditedRef = useRef(false);
  const [businessType, setBusinessType] = useState<BusinessTypeCode>('Fashion');
  const [mallType, setMallType] = useState<MallTypeCode>('Regional');
  const [mallLocationType, setMallLocationType] = useState<MallLocationType>('URBAN_CORE');
  const [locationContext, setLocationContext] = useState<LocationContextCode>('STREET_STORE');
  // F&B picks three things: type, format and service. Nothing is preselected: all three must be chosen.
  const [fbType, setFbType] = useState<FbType | undefined>(undefined);
  const [fbFormat, setFbFormat] = useState<LocationContextCode | undefined>(undefined);
  const [fbService, setFbService] = useState<FbService | undefined>(undefined);
  const [fbOutdoor, setFbOutdoor] = useState<boolean | undefined>(undefined);
  const [auditorName, setAuditorName] = useState(currentUserName || '');
  // The supervisor is recorded when someone actually approves the visit.
  const [supervisorName, setSupervisorName] = useState('');

  const [attributes, setAttributes] = useState<StoreAttributes>({
    has_window_display: true,
    has_fitting_room: true,
    has_mannequins: true,
    has_elevator: false,
    has_stairs: false,
    has_parking: false,
    has_customer_toilet: false,
    has_checkout_counter: true,
    has_food_service: false,
    has_anti_theft_gate: true,
    hasFittingRoom: true,
    hasShowcase: true,
    hasMannequins: true,
    hasElevator: false,
    // MALL-only facility defaults (all enabled unless unchecked on Step 6)
    mall_food_court: true,
    mall_kiosk: true,
    mall_info_counter: true,
    mall_mother_child_prayer: true,
    mall_kids_area: true,
    mall_ev_charging: true,
    mall_car_wash: true,
    mall_taxi_service: true,
    mall_first_aid: true,
    mall_atm_exchange: true,
    mall_smart_locker: true,
    mall_charging_station: true,
  });

  const toggleAttribute = (key: string, compatKey?: string) => {
    setAttributes((prev) => {
      const nextVal = !prev[key];
      const updated = { ...prev, [key]: nextVal };
      if (compatKey) updated[compatKey] = nextVal;
      return updated;
    });
  };

  // F&B choices of a saved branch. Branches saved before the three choices existed carry a single code
  // (RESTAURANT, TABLE_SERVICE ...): it fills the matching choice and the rest has to be picked.
  const applyStoreFb = (st: SavedStoreDirectoryItem) => {
    let t: FbType | undefined = st.fbType;
    let sv: FbService | undefined = st.fbService;
    let f: LocationContextCode | undefined = st.locationContext;
    if (f === 'RESTAURANT' || f === 'COFFEE_SHOP') { t = t ?? f; f = undefined; }
    else if (f === 'TABLE_SERVICE' || f === 'COUNTER_SERVICE') { sv = sv ?? f; f = undefined; }
    if (f !== 'STREET_STORE' && f !== 'FOOD_COURT') f = undefined;
    setFbType(t);
    setFbService(sv);
    setFbFormat(f);
    setFbOutdoor(st.fbOutdoor);
    return !!(t && f && sv && st.fbOutdoor !== undefined);
  };

  // Select store from directory & auto-populate everything
  const handleSelectSavedStore = (store: SavedStoreDirectoryItem) => {
    setSelectedStoreId(store.id);
    setBrandName(store.brandName);
    setBranchName(store.branchName);
    setAssessmentType(store.assessmentType);
    if (store.assessmentType === 'MALL') {
      setMallNoBranch(nameKey(store.branchName) === nameKey(MALL_NO_BRANCH_LABEL));
      setMallAddress(store.address || '');
      setMallCoords(store.coordinates || null);
      setLocationStatus(store.address || store.coordinates ? 'ready' : 'idle');
      setLocationError(null);
      autoLocateTriggeredRef.current = Boolean(store.address || store.coordinates);
    }
    if (store.businessType) setBusinessType(store.businessType);
    if (store.mallType) setMallType(store.mallType);
    if (store.mallLocationType) setMallLocationType(store.mallLocationType);
    if (store.locationContext) setLocationContext(store.locationContext);
    const fbDone = store.assessmentType === 'STORE' && store.businessType === 'F_B' ? applyStoreFb(store) : true;
    // Branches defined in the brand manager have no feature answers yet: keep the defaults.
    if (store.attributes && Object.keys(store.attributes).length) setAttributes(store.attributes);

    // Jump straight to confirmation, unless the branch has no recorded features yet (or an F&B branch
    // still has to choose its type, format and service).
    setStep(!fbDone ? 5 : store.attributes && Object.keys(store.attributes).length ? 7 : 4);
  };

  // Choosing a branch in the branch step fills what is known about it and carries on with the next steps.
  const pickBranch = (store: SavedStoreDirectoryItem) => {
    setSelectedStoreId(store.id);
    setBranchName(store.branchName);
    if (store.locationContext) setLocationContext(store.locationContext);
    if (store.assessmentType === assessmentType) {
      if (store.businessType) setBusinessType(store.businessType);
      if (store.mallType) setMallType(store.mallType);
      if (store.mallLocationType) setMallLocationType(store.mallLocationType);
      if (store.assessmentType === 'MALL') {
        setMallNoBranch(nameKey(store.branchName) === nameKey(MALL_NO_BRANCH_LABEL));
        setMallAddress(store.address || '');
        setMallCoords(store.coordinates || null);
        setLocationStatus(store.address || store.coordinates ? 'ready' : 'idle');
        setLocationError(null);
        autoLocateTriggeredRef.current = Boolean(store.address || store.coordinates);
      }
      if (store.assessmentType === 'STORE' && store.businessType === 'F_B') applyStoreFb(store);
    }
    if (store.attributes && Object.keys(store.attributes).length) setAttributes(store.attributes);
  };

  const handleDeleteSavedStore = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    if (window.confirm('آیا از حذف این فروشگاه از بانک شعب اطمینان دارید؟')) {
      await StoreService.deleteStore(id);
      setSavedStores((prev) => prev.filter((s) => s.id !== id));
      if (selectedStoreId === id) setSelectedStoreId(null);
    }
  };

  // Compile full profile
  const profile: AssessmentProfile = useMemo(() => {
    if (assessmentType === 'STORE') {
      return {
        assessmentType: 'STORE',
        businessType,
        locationContext,
        ...(businessType === 'F_B' ? { fbType, fbService, fbOutdoor } : {}),
        brand: brandName,
        branch: branchName,
        attributes,
      };
    } else {
      return {
        assessmentType: 'MALL',
        mallType,
        mallLocationType,
        locationContext,
        brand: brandName,
        branch: branchName,
        attributes,
      };
    }
  }, [assessmentType, businessType, locationContext, fbType, fbService, fbOutdoor, mallType, mallLocationType, brandName, branchName, attributes]);

  // Evaluated indicators via deterministic rule engine
  const { indicators: previewIndicators, auditTrail } = useMemo(() => {
    return generateDynamicChecklistWithAudit(allIndicators, profile);
  }, [allIndicators, profile]);

  const isFb = assessmentType === 'STORE' && businessType === 'F_B';
  const fbComplete = !!(fbType && fbFormat && fbService && fbOutdoor !== undefined);
  // The format follows the sector. F&B: the format is the one picked among street / food court; other
  // sectors fall back to the first format they have when the current one is not theirs.
  useEffect(() => {
    if (isFb) {
      if (locationContext !== (fbFormat ?? 'STREET_STORE')) setLocationContext(fbFormat ?? 'STREET_STORE');
      return;
    }
    const list = storeFormatsFor(assessmentType === 'STORE' ? businessType : undefined);
    if (!list.some((f) => f.code === locationContext)) setLocationContext(list.find((f) => f.code === 'STREET_STORE')?.code ?? list[0].code);
  }, [assessmentType, businessType, locationContext, isFb, fbFormat]);

  // How many F&B indicators an option would leave, given the other two choices (a row needs an X in each).
  const fbOptionCount = (kind: 'type' | 'format' | 'service' | 'outdoor', code: string) => {
    const chosen = [kind === 'type' ? code : fbType, kind === 'format' ? code : fbFormat, kind === 'service' ? code : fbService].filter(Boolean) as string[];
    const outdoor = kind === 'outdoor' ? code === 'YES' : fbOutdoor;
    return allIndicators.filter(
      (i) =>
        i.template === 'STORE' &&
        i.status !== 'ARCHIVED' &&
        (!i.applicableBusinessTypes?.length || i.applicableBusinessTypes.includes('F_B')) &&
        chosen.every((c) => !i.applicableFormats?.length || i.applicableFormats.includes(c as LocationContextCode)) &&
        !(outdoor === false && !!i.applicableFormats?.length && i.subject.trim() === FB_OUTDOOR_TOPIC),
    ).length;
  };

  // How many indicators each store format asks for this sector (shown when the format is chosen).
  const formatCounts = useMemo(() => {
    const out: Record<string, number> = {};
    if (assessmentType !== 'STORE' || businessType === 'F_B') return out;
    for (const { code } of storeFormatsFor(businessType)) {
      out[code] = generateDynamicChecklistWithAudit(allIndicators, { ...profile, locationContext: code }).indicators.length;
    }
    return out;
  }, [allIndicators, profile, assessmentType, businessType]);

  const uniqueSectionsCount = useMemo(() => {
    return new Set(previewIndicators.map((i) => i.journeyStage)).size;
  }, [previewIndicators]);

  const mandatoryPhotoCount = useMemo(() => {
    return previewIndicators.filter((i) => i.requiresPhoto).length;
  }, [previewIndicators]);

  const estimatedMinutes = Math.max(15, Math.round(previewIndicators.length * 0.35));

  const activeBrands = useMemo(() => brands.filter((b) => b.isActive), [brands]);
  // Branches of the chosen brand: its directory entries, under its current name or any earlier one.
  const brandBranches = useMemo(() => {
    const brand = brands.find((b) => nameKey(b.name) === nameKey(brandName));
    const keys = new Set([brandName, ...(brand ? [brand.name, ...brand.aliases] : [])].map(nameKey));
    return savedStores.filter((s) => keys.has(nameKey(s.brandName)) && s.isActive !== false);
  }, [brands, brandName, savedStores]);

  useEffect(() => {
    return () => {
      if (locateWatchdogRef.current !== null) {
        window.clearTimeout(locateWatchdogRef.current);
      }
    };
  }, []);

  const captureMallLocation = (force = false) => {
    if (assessmentType !== 'MALL') return;
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setLocationStatus('error');
      setLocationError('مرورگر شما از ثبت خودکار موقعیت مکانی پشتیبانی نمی‌کند؛ می‌توانید نشانی را دستی وارد کنید.');
      return;
    }

    if (locateWatchdogRef.current !== null) {
      window.clearTimeout(locateWatchdogRef.current);
    }
    const reqId = ++locateReqIdRef.current;
    if (force) manualAddressEditedRef.current = false;

    setLocationStatus('locating');
    setLocationError(null);

    // Hard watchdog so the UI can NEVER stay stuck on "در حال دریافت..."
    locateWatchdogRef.current = window.setTimeout(() => {
      if (locateReqIdRef.current !== reqId) return;
      locateReqIdRef.current += 1;
      setLocationStatus('error');
      setLocationError('پاسخی از GPS گوشی دریافت نشد. دسترسی موقعیت (Location) را بررسی کنید یا نشانی را دستی بنویسید.');
    }, 15500);

    const clearWatchdog = () => {
      if (locateWatchdogRef.current !== null) {
        window.clearTimeout(locateWatchdogRef.current);
        locateWatchdogRef.current = null;
      }
    };

    const handleSuccess = (pos: GeolocationPosition) => {
      if (locateReqIdRef.current !== reqId) return;
      clearWatchdog();

      const lat = Number(pos.coords.latitude.toFixed(6));
      const lng = Number(pos.coords.longitude.toFixed(6));
      const coordsText = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;

      // Mark ready immediately with coordinates — never block on reverse geocoding
      setMallCoords({ lat, lng });
      setMallAddress((prev) => (force || !prev.trim() ? coordsText : prev));
      setLocationStatus('ready');

      // Upgrade coordinates to a readable Persian address in the background
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 3500);
      fetch(
        `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&accept-language=fa`,
        { signal: controller.signal }
      )
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (!data || locateReqIdRef.current !== reqId || manualAddressEditedRef.current) return;
          const addr = data?.address;
          const compact = [
            addr?.city || addr?.town || addr?.county || addr?.state,
            addr?.suburb || addr?.neighbourhood || addr?.district,
            addr?.road,
          ]
            .filter(Boolean)
            .join('، ');
          const resolved = compact || data?.display_name || '';
          if (resolved) {
            setMallAddress((prev) => (prev === coordsText || !prev.trim() ? resolved : prev));
          }
        })
        .catch(() => {
          // Keep coordinates if reverse-geocoding is blocked or slow
        })
        .finally(() => {
          window.clearTimeout(timer);
        });
    };

    const tryIpFallback = async () => {
      if (locateReqIdRef.current !== reqId) return;
      try {
        const controller = new AbortController();
        const timer = window.setTimeout(() => controller.abort(), 4500);
        const res = await fetch('https://ipwho.is/?lang=en', { signal: controller.signal });
        window.clearTimeout(timer);
        if (!res.ok) throw new Error('ip_fail');
        const data = await res.json();
        if (locateReqIdRef.current !== reqId) return;
        if (data?.success && typeof data.latitude === 'number' && typeof data.longitude === 'number') {
          const lat = Number(data.latitude.toFixed(6));
          const lng = Number(data.longitude.toFixed(6));
          const parts = [data.country, data.region, data.city].filter(Boolean).join('، ');
          const text = parts || `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
          setMallCoords({ lat, lng });
          setMallAddress((prev) => (force || !prev.trim() ? text : prev));
          setLocationStatus('ready');
          setLocationError(null);
          return;
        }
      } catch {
        // Ignore and show helpful manual entry message below
      }
      if (locateReqIdRef.current !== reqId) return;
      setLocationStatus('error');
      setLocationError('زمان دریافت موقعیت به پایان رسید؛ GPS گوشی را روشن کنید یا نشانی را دستی وارد کنید.');
    };

    const handleError = (err: GeolocationPositionError) => {
      if (locateReqIdRef.current !== reqId) return;
      clearWatchdog();
      if (err.code === err.PERMISSION_DENIED) {
        setLocationStatus('error');
        setLocationError('دسترسی به موقعیت مکانی بسته است؛ در تنظیمات مرورگر اجازهٔ Location را فعال کنید یا نشانی را دستی بنویسید.');
      } else {
        // TIMEOUT or POSITION_UNAVAILABLE (common indoors / with VPN): fall back to approximate IP location
        void tryIpFallback();
      }
    };

    // Accept cached location immediately if available; otherwise Wi-Fi/cell lookup
    navigator.geolocation.getCurrentPosition(handleSuccess, handleError, {
      enableHighAccuracy: false,
      timeout: 10000,
      maximumAge: 600000,
    });
  };

  const chooseBrand = (name: string) => {
    if (nameKey(name) !== nameKey(brandName)) {
      setBranchName('');
      setSelectedStoreId(null);
      setMallNoBranch(false);
      setMallAddress('');
      setMallCoords(null);
      setLocationStatus('idle');
      setLocationError(null);
      autoLocateTriggeredRef.current = false;
    }
    setBrandName(name);
  };

  // From the list: a new branch for this brand goes straight to the branch step.
  const startBranchOf = (name: string) => {
    chooseBrand(name);
    setWizardMode('MANUAL');
    setStep(3);
  };

  const [branchBusy, setBranchBusy] = useState(false);
  const [branchError, setBranchError] = useState<string | null>(null);
  // Defining a branch saves it in the brand's list right away, so it exists even if the visit is not started.
  const defineBranch = async () => {
    const name = branchName.trim();
    if (!name || !brandName.trim()) return;
    setBranchBusy(true);
    setBranchError(null);
    try {
      const exact = brandBranches.find((b) => nameKey(b.branchName) === nameKey(name));
      const saved = exact || (await StoreService.saveStore({
        brandName,
        branchName: name,
        assessmentType,
        businessType: assessmentType === 'STORE' ? businessType : undefined,
        mallType: assessmentType === 'MALL' ? mallType : undefined,
        ...(assessmentType === 'MALL' ? { mallLocationType } : {}),
        locationContext,
        ...(assessmentType === 'MALL' && mallAddress.trim() ? { address: mallAddress.trim() } : {}),
        ...(assessmentType === 'MALL' && mallCoords ? { coordinates: mallCoords } : {}),
        ...(isFb ? { fbType, fbService, fbOutdoor } : {}),
        attributes: undefined as any,
      }));
      setSavedStores(await StoreService.getAllStores());
      await onBrandsChanged?.();
      setBranchName(saved.branchName);
      setSelectedStoreId(saved.id);
    } catch (e: any) {
      setBranchError(e?.message || 'تعریف شعبه انجام نشد.');
    } finally {
      setBranchBusy(false);
    }
  };

  // A branch picked on another screen: fill it in and continue from there.
  useEffect(() => {
    if (!preset) return;
    const found = savedStores.find((s) => nameKey(s.brandName) === nameKey(preset.brandName) && nameKey(s.branchName) === nameKey(preset.branchName));
    if (!found && !savedStores.length) return; // the directory is still loading
    if (found) handleSelectSavedStore(found);
    else {
      setBrandName(preset.brandName);
      setBranchName(preset.branchName);
      setWizardMode('MANUAL');
      setStep(4);
    }
    onPresetUsed?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preset, savedStores]);

  const defineBrand = async () => {
    if (newBrand.trim().length < 2) return;
    setBrandBusy(true);
    setBrandError(null);
    try {
      const brand = await BrandService.create({ name: newBrand, businessType: assessmentType === 'STORE' ? businessType : undefined });
      await onBrandsChanged?.();
      chooseBrand(brand.name);
      setNewBrand('');
    } catch (e: any) {
      setBrandError(e?.message || 'تعریف برند انجام نشد.');
    } finally {
      setBrandBusy(false);
    }
  };

  const handleStart = async () => {
    // 1. Persist to database if toggle is checked
    if (saveToDirectory) {
      await StoreService.saveStore({
        brandName,
        branchName: brandBranches.find((b) => nameKey(b.branchName) === nameKey(branchName))?.branchName || branchName,
        assessmentType,
        businessType: assessmentType === 'STORE' ? businessType : undefined,
        mallType: assessmentType === 'MALL' ? mallType : undefined,
        ...(assessmentType === 'MALL' ? { mallLocationType } : {}),
        locationContext,
        ...(assessmentType === 'MALL' && mallAddress.trim() ? { address: mallAddress.trim() } : {}),
        ...(assessmentType === 'MALL' && mallCoords ? { coordinates: mallCoords } : {}),
        ...(isFb ? { fbType, fbService, fbOutdoor } : {}),
        attributes,
        ...(auditorName ? { auditorName } : {}),
        ...(supervisorName ? { supervisorName } : {}),
      });
    }

    // 2. Launch assessment session
    const session: VisitSession = {
      id: 'visit_' + Date.now(),
      visitCode: `VST-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
      brandName,
      branchName,
      assessmentType,
      businessType: assessmentType === 'STORE' ? businessType : undefined,
      locationContext,
      ...(isFb ? { fbType, fbService, fbOutdoor } : {}),
      mallType: assessmentType === 'MALL' ? mallType : undefined,
      ...(assessmentType === 'MALL' ? { mallLocationType } : {}),
      ...(assessmentType === 'MALL' && mallAddress.trim() ? { address: mallAddress.trim() } : {}),
      ...(assessmentType === 'MALL' && mallCoords ? { coordinates: mallCoords } : {}),
      attributes,
      auditorName,
      supervisorName,
      startedAt: new Date().toISOString(),
      status: 'IN_PROGRESS',
      indicators: previewIndicators,
      responses: {},
    };

    onStartVisit(session);
  };

  const filteredStores = useMemo(() => {
    if (!storeSearchQuery.trim()) return savedStores;
    const q = storeSearchQuery.toLowerCase();
    return savedStores.filter(
      (s) =>
        s.brandName.toLowerCase().includes(q) ||
        s.branchName.toLowerCase().includes(q) ||
        (s.businessType && s.businessType.toLowerCase().includes(q)) ||
        (s.address && s.address.toLowerCase().includes(q))
    );
  }, [savedStores, storeSearchQuery]);

  // The directory, grouped by brand; brands without a branch are listed too so a first branch can be added.
  const storeGroups = useMemo(() => {
    const groups = new Map<string, { name: string; stores: SavedStoreDirectoryItem[] }>();
    const key = (n: string) => nameKey(brands.find((b) => [b.name, ...b.aliases].some((x) => nameKey(x) === nameKey(n)))?.name || n);
    const displayName = (n: string) => brands.find((b) => [b.name, ...b.aliases].some((x) => nameKey(x) === nameKey(n)))?.name || n;
    const q = storeSearchQuery.trim();
    for (const b of brands) if (b.isActive && !q) groups.set(nameKey(b.name), { name: b.name, stores: [] });
    for (const st of filteredStores) {
      if (st.isActive === false) continue;
      const k = key(st.brandName);
      if (!groups.has(k)) groups.set(k, { name: displayName(st.brandName), stores: [] });
      groups.get(k)!.stores.push(st);
    }
    return [...groups.values()].sort((a, b) => b.stores.length - a.stores.length || a.name.localeCompare(b.name, 'fa'));
  }, [brands, filteredStores, storeSearchQuery]);


  // The facilities step only filters indicators of sectors without a workbook per format; skip it otherwise.
  const skipFacilities = assessmentType === 'STORE' && sectorHasFormatWorkbooks(businessType);
  const totalSteps = skipFacilities ? 6 : 7;
  const shownStep = skipFacilities && step === 7 ? 6 : step;

  const stepTitles = [
    'انتخاب یا ثبت فروشگاه',
    'مجموعه / برند',
    'شعبه محل ارزیابی',
    assessmentType === 'STORE' ? 'بخش (سکتور) مورد نظر' : 'مقیاس مرکز خرید',
    assessmentType === 'STORE' ? 'موقعیت مکانی فروشگاه' : 'موقعیت جغرافیایی مرکز خرید',
    assessmentType === 'STORE' ? 'امکانات فیزیکی محل مورد ارزیابی' : 'امکانات و بخش‌های مرکز خرید',
    'پیش‌نمایش فرم و تایید',
  ];

  const railPhoto =
    step === 3 ? '/images/loc-street.jpg' :
    step === 4 || step === 5 ? '/images/loc-mall.jpg' :
    '/images/retail-hero.jpg';

  const visibleStepLabels = skipFacilities
    ? [stepTitles[0], stepTitles[1], stepTitles[2], stepTitles[3], stepTitles[4], stepTitles[6]]
    : stepTitles;

  return (
    <div className="wizard-split">
      {/* Dark Navy Vertical Stepper Rail (Exact Mockup Match) */}
      <aside className="wizard-rail" aria-label="مراحل ایجاد بازدید جدید">
        <div className="wizard-rail__hero">
          <img src={railPhoto} alt="" aria-hidden="true" />
          <div className="wizard-rail__hero-scrim" aria-hidden="true" />
          <div className="wizard-rail__hero-text">
            <strong>{stepTitles[step - 1]}</strong>
            <span>ایجاد بازدید جدید</span>
          </div>
        </div>
        <div className="wizard-rail__body">
          <div className="wizard-rail__meta">
            <span>مسیر آماده‌سازی بازدید</span>
            <span>{faDigits(shownStep)} از {faDigits(totalSteps)}</span>
          </div>
          <div className="wizard-rail__bar" aria-hidden="true">
            <span style={{ width: `${(shownStep / totalSteps) * 100}%` }} />
          </div>
          <div className="wizard-rail__steps">
            {visibleStepLabels.map((title, idx) => {
              const num = idx + 1;
              const isDone = num < shownStep;
              const isActive = num === shownStep;
              return (
                <div
                  key={title}
                  className={`wizard-rail__step ${isDone ? 'is-done' : isActive ? 'is-active' : ''}`}
                >
                  <span className="wizard-rail__step-num">
                    {isDone ? <Check size={13} /> : faDigits(num)}
                  </span>
                  <span>{title}</span>
                </div>
              );
            })}
          </div>
        </div>
      </aside>

      {/* Main Step Card Column */}
      <div className="wizard-main-col">
        <div className="wizard-step-pill">
          <span>●</span>
          <span>مرحله {faDigits(shownStep)} از {faDigits(totalSteps)}</span>
        </div>

        {/* Main Step Card */}
        <div key={step} className="glass-panel wizard-step-card">
        <div>
          {/* ================================================================ */}
          {/* STEP 1: STORE DIRECTORY / ASSESSMENT TYPE SELECTION */}
          {/* ================================================================ */}
          {step === 1 && (
            <div>
              {/* Toggle Between Saved Directory and New Store */}
              <div
                style={{
                  display: 'flex',
                  background: 'var(--theme-nav-btn-bg)',
                  borderRadius: '12px',
                  padding: 4,
                  marginBottom: 16,
                  border: '1px solid var(--theme-card-border)',
                }}
              >
                <button
                  type="button"
                  onClick={() => setWizardMode('DIRECTORY')}
                  style={{
                    flex: 1,
                    padding: '8px 12px',
                    borderRadius: '9px',
                    border: 'none',
                    background: wizardMode === 'DIRECTORY' ? 'var(--theme-card-bg)' : 'transparent',
                    color: wizardMode === 'DIRECTORY' ? 'var(--rs-color-brand-cyan)' : 'var(--theme-text-muted)',
                    fontWeight: wizardMode === 'DIRECTORY' ? 800 : 600,
                    fontSize: 12,
                    cursor: 'pointer',
                    boxShadow: wizardMode === 'DIRECTORY' ? '0 2px 8px rgba(0,0,0,0.06)' : 'none',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                    transition: 'all 150ms ease',
                  }}
                >
                  <BookmarkCheck size={15} />
                  <span>فروشگاه‌های ذخیره‌شده ({savedStores.length})</span>
                </button>

                <button
                  type="button"
                  onClick={() => setWizardMode('MANUAL')}
                  style={{
                    flex: 1,
                    padding: '8px 12px',
                    borderRadius: '9px',
                    border: 'none',
                    background: wizardMode === 'MANUAL' ? 'var(--theme-card-bg)' : 'transparent',
                    color: wizardMode === 'MANUAL' ? 'var(--rs-color-brand-cyan)' : 'var(--theme-text-muted)',
                    fontWeight: wizardMode === 'MANUAL' ? 800 : 600,
                    fontSize: 12,
                    cursor: 'pointer',
                    boxShadow: wizardMode === 'MANUAL' ? '0 2px 8px rgba(0,0,0,0.06)' : 'none',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                    transition: 'all 150ms ease',
                  }}
                >
                  <Plus size={15} />
                  <span>تعریف فروشگاه جدید</span>
                </button>
              </div>

              {/* MODE 1: SAVED STORES DIRECTORY */}
              {wizardMode === 'DIRECTORY' && (
                <div>
                  {/* Search Bar for Directory */}
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      background: 'var(--theme-input-bg)',
                      border: '1px solid var(--theme-input-border)',
                      borderRadius: '10px',
                      padding: '8px 12px',
                      marginBottom: 12,
                    }}
                  >
                    <Search size={16} color="var(--theme-text-muted)" />
                    <input
                      type="text"
                      placeholder="جستجوی سریع بین فروشگاه‌ها و شعب..."
                      value={storeSearchQuery}
                      onChange={(e) => setStoreSearchQuery(e.target.value)}
                      style={{
                        border: 'none',
                        background: 'transparent',
                        outline: 'none',
                        width: '100%',
                        fontSize: 12,
                        color: 'var(--theme-text-primary)',
                      }}
                    />
                    {storeSearchQuery && (
                      <button
                        type="button"
                        onClick={() => setStoreSearchQuery('')}
                        style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: 'gray', padding: 2 }}
                      >
                        ×
                      </button>
                    )}
                  </div>

                  {/* List of Saved Stores */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxHeight: 310, overflowY: 'auto', paddingLeft: 4 }}>
                    {storeGroups.map((group) => (
                    <React.Fragment key={group.name}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 4 }}>
                      <strong style={{ fontSize: 13, color: 'var(--theme-text-primary)' }}>{group.name} <span style={{ fontWeight: 400, color: 'var(--theme-text-muted)', fontSize: 11 }}>· {faDigits(group.stores.length)} شعبه</span></strong>
                      <button type="button" className="btn-secondary" style={{ fontSize: 11, padding: '4px 10px', minHeight: 28 }} onClick={() => startBranchOf(group.name)}>
                        <Plus size={12} /> شعبهٔ جدید
                      </button>
                    </div>
                    {group.stores.length === 0 && (
                      <div style={{ fontSize: 11, color: 'var(--theme-text-muted)', padding: '2px 4px 6px' }}>این برند هنوز شعبه‌ای ندارد؛ با «شعبهٔ جدید» اولین شعبه را تعریف کنید.</div>
                    )}
                    {group.stores.map((store) => {
                      const isSelected = selectedStoreId === store.id;
                      return (
                        <div
                          key={store.id}
                          className={`wizard-option-card ${isSelected ? 'is-selected' : ''}`}
                          onClick={() => handleSelectSavedStore(store)}
                          style={{
                            padding: '12px 14px',
                            borderRadius: '12px',
                            border: `1.5px solid ${isSelected ? 'var(--rs-color-brand-cyan)' : 'var(--theme-card-border)'}`,
                            background: isSelected ? 'rgba(0, 167, 242, 0.08)' : 'var(--theme-card-bg)',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 12,
                            transition: 'all 150ms ease',
                            boxShadow: '0 2px 6px rgba(0,0,0,0.02)',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1, minWidth: 0 }}>
                            <div
                              style={{
                                width: 38,
                                height: 38,
                                borderRadius: 10,
                                background: store.assessmentType === 'STORE' ? 'rgba(0, 167, 242, 0.15)' : 'rgba(45, 157, 120, 0.15)',
                                color: store.assessmentType === 'STORE' ? 'var(--rs-color-brand-cyan)' : 'var(--rs-color-success)',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                flexShrink: 0,
                              }}
                            >
                              {store.assessmentType === 'STORE' ? <Store size={20} /> : <Building2 size={20} />}
                            </div>

                            <div style={{ overflow: 'hidden' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                <strong style={{ fontSize: 13, color: 'var(--theme-text-primary)' }}>
                                  {store.brandName}
                                </strong>
                                <span style={{ fontSize: 12, color: 'var(--theme-text-muted)' }}>
                                  • {store.branchName}
                                </span>
                              </div>

                              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 3, flexWrap: 'wrap' }}>
                                <span
                                  style={{
                                    fontSize: 11,
                                    background: 'var(--theme-badge-bg)',
                                    color: 'var(--theme-text-muted)',
                                    padding: '1px 6px',
                                    borderRadius: 4,
                                    fontWeight: 700,
                                  }}
                                >
                                  {store.assessmentType === 'STORE' ? (store.businessType ? profileLabel(store.businessType) : 'فروشگاهی') : (store.mallType ? profileLabel(store.mallType) : 'مرکز خرید')}
                                </span>

                                {store.lastVisitedAt && (
                                  <span style={{ fontSize: 11, color: 'var(--rs-color-brand-cyan)', direction: 'rtl' }}>
                                    آخرین ارزیابی: {new Date(store.lastVisitedAt).toLocaleDateString('fa-IR')}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <button
                              type="button"
                              onClick={() => handleSelectSavedStore(store)}
                              className="btn-primary"
                              style={{ fontSize: 11, padding: '6px 12px', minHeight: 32, whiteSpace: 'nowrap' }}
                            >
                              انتخاب سریع
                            </button>
                            <button
                              type="button"
                              onClick={(e) => handleDeleteSavedStore(e, store.id)}
                              style={{
                                background: 'transparent',
                                border: 'none',
                                color: 'var(--theme-text-muted)',
                                padding: 6,
                                cursor: 'pointer',
                                borderRadius: 6,
                              }}
                              title="حذف از دیتابیس"
                              aria-label="حذف فروشگاه"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                    </React.Fragment>
                    ))}

                    {storeGroups.length === 0 && (
                      <div style={{ textAlign: 'center', padding: '24px 12px', color: 'var(--theme-text-muted)', fontSize: 12 }}>
                        فروشگاهی با این نام یافت نشد. می‌توانید با گزینه «تعریف فروشگاه جدید» فروشگاه مد نظر را اضافه کنید.
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* MODE 2: MANUAL NEW STORE TYPE SELECTION */}
              {wizardMode === 'MANUAL' && (
                <div>
                  <h3 style={{ fontSize: 15, fontWeight: 800, marginBottom: 6 }}>انتخاب نوع واحد مورد ارزیابی</h3>
                  <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 14 }}>
                    نوع واحد مورد ارزیابی را مشخص کنید.
                  </p>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                    <button
                      type="button"
                      onClick={() => setAssessmentType('STORE')}
                      style={{
                        padding: '18px 12px',
                        borderRadius: '14px',
                        border: `2px solid ${assessmentType === 'STORE' ? 'var(--rs-color-brand-cyan)' : 'var(--theme-card-border)'}`,
                        background: assessmentType === 'STORE' ? 'rgba(0, 167, 242, 0.1)' : 'var(--theme-card-bg)',
                        color: 'var(--theme-text-primary)',
                        cursor: 'pointer',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: 10,
                        textAlign: 'center',
                        transition: 'all 150ms ease',
                      }}
                    >
                      <div
                        style={{
                          width: 48,
                          height: 48,
                          borderRadius: '50%',
                          background: assessmentType === 'STORE' ? 'rgba(0, 167, 242, 0.2)' : 'var(--theme-nav-btn-bg)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <Store size={26} color={assessmentType === 'STORE' ? 'var(--rs-color-brand-cyan)' : '#94A3B8'} />
                      </div>
                      <div>
                        <strong style={{ fontSize: 14, display: 'block', fontWeight: 800 }}>ارزیابی فروشگاه</strong>
                        <span style={{ fontSize: 11, color: 'var(--theme-text-muted)', marginTop: 2, display: 'block' }}>ارزیابی یک واحد فروشگاهی</span>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setAssessmentType('MALL');
                        setAttributes((prev) => ({
                          ...prev,
                          has_parking: true,
                          hasParking: true,
                          has_elevator: true,
                          hasElevator: true,
                          has_customer_toilet: true,
                          hasCustomerToilet: true,
                        }));
                      }}
                      style={{
                        padding: '18px 12px',
                        borderRadius: '14px',
                        border: `2px solid ${assessmentType === 'MALL' ? 'var(--rs-color-brand-cyan)' : 'var(--theme-card-border)'}`,
                        background: assessmentType === 'MALL' ? 'rgba(0, 167, 242, 0.1)' : 'var(--theme-card-bg)',
                        color: 'var(--theme-text-primary)',
                        cursor: 'pointer',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: 10,
                        textAlign: 'center',
                        transition: 'all 150ms ease',
                      }}
                    >
                      <div
                        style={{
                          width: 48,
                          height: 48,
                          borderRadius: '50%',
                          background: assessmentType === 'MALL' ? 'rgba(0, 167, 242, 0.2)' : 'var(--theme-nav-btn-bg)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <Building2 size={26} color={assessmentType === 'MALL' ? 'var(--rs-color-brand-cyan)' : '#94A3B8'} />
                      </div>
                      <div>
                        <strong style={{ fontSize: 14, display: 'block', fontWeight: 800 }}>ارزیابی مرکز خرید</strong>
                        <span style={{ fontSize: 11, color: 'var(--theme-text-muted)', marginTop: 2, display: 'block' }}>ارزیابی زیرساخت کل مجتمع</span>
                      </div>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ================================================================ */}
          {/* STEP 2: BRAND */}
          {/* ================================================================ */}
          {step === 2 && (
            <div>
              <h2 style={{ fontSize: 17, fontWeight: 800, marginBottom: 6 }}>مرحله ۲: مجموعه یا برند</h2>
              <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 14 }}>
                برند مورد ارزیابی را انتخاب کنید، یا اگر برای اولین بار است برند جدید تعریف کنید. گزارش کل کسب‌وکار همهٔ شعب هر برند را با هم مقایسه می‌کند.
              </p>

              {activeBrands.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 16 }} role="group" aria-label="برندهای تعریف‌شده">
                  {activeBrands.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => chooseBrand(b.name)}
                      aria-pressed={nameKey(brandName) === nameKey(b.name)}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 7,
                        padding: '8px 14px',
                        borderRadius: 'var(--radius-full)',
                        border: '1px solid var(--border-subtle)',
                        background: nameKey(brandName) === nameKey(b.name) ? 'var(--rs-color-brand-cyan)' : 'var(--theme-input-bg)',
                        color: nameKey(brandName) === nameKey(b.name) ? '#FFFFFF' : 'var(--theme-text-primary)',
                        fontSize: 13,
                        cursor: 'pointer',
                      }}
                    >
                      {b.logoDataUrl && (
                        <img
                          src={b.logoDataUrl}
                          alt=""
                          style={{
                            width: 20,
                            height: 20,
                            borderRadius: 5,
                            objectFit: 'contain',
                            background: '#FFFFFF',
                            flexShrink: 0,
                          }}
                        />
                      )}
                      {b.name}
                    </button>
                  ))}
                </div>
              )}

              <div style={{ marginBottom: 6 }}>
                <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-muted)', display: 'block', marginBottom: 6 }}>
                  {activeBrands.length ? 'برند جدید:' : 'نام برند / مرکز:'}
                </label>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input
                    type="text"
                    value={newBrand}
                    onChange={(e) => setNewBrand(e.target.value)}
                    className="friction-textarea"
                    style={{ minHeight: 44, padding: '10px 14px', fontSize: 14, flex: 1 }}
                    placeholder="نام برند را بنویسید…"
                    onKeyDown={(e) => e.key === 'Enter' && defineBrand()}
                  />
                  <button type="button" className="btn-secondary" disabled={brandBusy || newBrand.trim().length < 2} onClick={defineBrand}>
                    <Plus size={15} /> تعریف برند
                  </button>
                </div>
                {brandError && <div className="auth-error" role="alert" style={{ marginTop: 8 }}>{brandError}</div>}
              </div>
              {brandName && <p style={{ fontSize: 12, marginTop: 10 }}>برند انتخاب‌شده: <strong>{brandName}</strong></p>}
            </div>
          )}

          {/* ================================================================ */}
          {/* STEP 3: BRANCH */}
          {/* ================================================================ */}
          {step === 3 && (
            <div>
              <h2 style={{ fontSize: 17, fontWeight: 800, marginBottom: 6 }}>مرحله ۳: شعبه و موقعیت</h2>
              <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 14 }}>
                نام و نشانی دقیق این شعبه را وارد نمایید.
              </p>

              <div style={{ marginBottom: 14 }}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                    marginBottom: 6,
                  }}
                >
                  <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-muted)', display: 'block' }}>
                    نام شعبه:
                  </label>
                  {assessmentType === 'MALL' && (
                    <button
                      type="button"
                      aria-pressed={mallNoBranch}
                      onClick={() => {
                        const next = !mallNoBranch;
                        setMallNoBranch(next);
                        setBranchError(null);
                        if (next) {
                          setBranchName(MALL_NO_BRANCH_LABEL);
                          if (!autoLocateTriggeredRef.current && !mallCoords && !mallAddress.trim()) {
                            autoLocateTriggeredRef.current = true;
                            captureMallLocation(false);
                          }
                        } else if (nameKey(branchName) === nameKey(MALL_NO_BRANCH_LABEL)) {
                          setBranchName('');
                        }
                      }}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 5,
                        padding: '4px 10px',
                        borderRadius: 'var(--radius-full)',
                        border: `1px solid ${mallNoBranch ? '#2789B5' : '#D0DFE9'}`,
                        background: mallNoBranch ? '#E5F3F9' : '#FFFFFF',
                        color: mallNoBranch ? '#173A54' : '#4A6174',
                        fontSize: 11.5,
                        fontWeight: 700,
                        cursor: 'pointer',
                        transition: 'all 150ms ease',
                      }}
                    >
                      {mallNoBranch && <Check size={13} color="#2789B5" />}
                      شعبه ندارد
                    </button>
                  )}
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input
                    type="text"
                    value={mallNoBranch && assessmentType === 'MALL' ? '' : branchName}
                    disabled={assessmentType === 'MALL' && mallNoBranch}
                    onChange={(e) => {
                      const val = e.target.value;
                      setBranchName(val);
                      if (
                        assessmentType === 'MALL' &&
                        val.trim().length >= 1 &&
                        !autoLocateTriggeredRef.current &&
                        !mallCoords &&
                        !mallAddress.trim()
                      ) {
                        autoLocateTriggeredRef.current = true;
                        captureMallLocation(false);
                      }
                    }}
                    className="friction-textarea"
                    style={{
                      minHeight: 44,
                      padding: '10px 14px',
                      fontSize: 14,
                      flex: 1,
                      ...(assessmentType === 'MALL' && mallNoBranch
                        ? { opacity: 0.6, background: '#F0F4F7', cursor: 'not-allowed' }
                        : {}),
                    }}
                    placeholder={
                      assessmentType === 'MALL' && mallNoBranch
                        ? 'بدون شعبه انتخاب شده است'
                        : 'نام شعبه، مثلاً: ولیعصر، طبقه G1 کوروش…'
                    }
                    onKeyDown={(e) => e.key === 'Enter' && defineBranch()}
                  />
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={branchBusy || !branchName.trim() || (assessmentType === 'MALL' && mallNoBranch)}
                    onClick={defineBranch}
                  >
                    <Plus size={15} /> تعریف شعبه
                  </button>
                </div>
                {assessmentType === 'MALL' && mallNoBranch && (
                  <p style={{ fontSize: 11.5, color: '#207DA7', fontWeight: 600, marginTop: 6 }}>
                    این مرکز خرید بدون شعبه ثبت می‌شود و می‌توانید مستقیم به مرحله بعدی بروید.
                  </p>
                )}
                {branchError && <div className="auth-error" role="alert" style={{ marginTop: 8 }}>{branchError}</div>}
                {selectedStoreId && brandBranches.some((b) => b.id === selectedStoreId && nameKey(b.branchName) === nameKey(branchName)) && (
                  <p style={{ fontSize: 12, marginTop: 8 }}>شعبهٔ <strong>{branchName}</strong> برای برند <strong>{brandName}</strong> ثبت شده است.</p>
                )}
              </div>

              {/* MALL-ONLY: Automatic & editable location capture */}
              {assessmentType === 'MALL' && (
                <div
                  style={{
                    background: '#F5FAFC',
                    border: '1px solid #D0DFE9',
                    borderRadius: 12,
                    padding: 12,
                    marginBottom: 14,
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                      flexWrap: 'wrap',
                      marginBottom: 8,
                    }}
                  >
                    <label
                      htmlFor="mall-location-input"
                      style={{
                        fontSize: 12,
                        fontWeight: 700,
                        color: '#173A54',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                      }}
                    >
                      <MapPin size={15} color="#2789B5" />
                      لوکیشن مرکز خرید (قابل ویرایش)
                    </label>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        onClick={() => setMapPickerOpen(true)}
                        className="btn-secondary"
                        style={{
                          minHeight: 34,
                          padding: '4px 10px',
                          fontSize: 11.5,
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 5,
                          whiteSpace: 'nowrap',
                          borderColor: '#2789B5',
                          color: '#173A54',
                          background: '#E5F3F9',
                        }}
                      >
                        <MapIcon size={13} color="#2789B5" />
                        انتخاب روی نقشه
                      </button>
                      <button
                        type="button"
                        onClick={() => captureMallLocation(true)}
                        disabled={locationStatus === 'locating'}
                        className="btn-secondary"
                        style={{
                          minHeight: 34,
                          padding: '4px 10px',
                          fontSize: 11.5,
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 5,
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {locationStatus === 'locating' ? (
                          <Loader2 size={13} className="spinning" />
                        ) : mallCoords ? (
                          <RefreshCw size={13} />
                        ) : (
                          <MapPin size={13} />
                        )}
                        {locationStatus === 'locating'
                          ? 'در حال دریافت…'
                          : mallCoords
                            ? 'به‌روزرسانی لوکیشن'
                            : 'ثبت موقعیت فعلی'}
                      </button>
                    </div>
                  </div>

                  <input
                    id="mall-location-input"
                    type="text"
                    value={mallAddress}
                    onChange={(e) => {
                      manualAddressEditedRef.current = true;
                      setMallAddress(e.target.value);
                    }}
                    className="friction-textarea"
                    style={{
                      minHeight: 42,
                      padding: '8px 12px',
                      fontSize: 13,
                      width: '100%',
                      background: '#FFFFFF',
                    }}
                    placeholder="همزمان با تایپ نام مرکز خرید، موقعیت شما ثبت می‌شود یا می‌توانید دستی ویرایش کنید…"
                  />

                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                      flexWrap: 'wrap',
                      marginTop: 7,
                      fontSize: 11,
                    }}
                  >
                    {locationStatus === 'locating' && (
                      <span style={{ color: '#2789B5', fontWeight: 600 }}>
                        در حال تشخیص موقعیت فعلی شما…
                      </span>
                    )}
                    {locationStatus === 'ready' && (
                      <span style={{ color: '#1E7A56', fontWeight: 600 }}>
                        موقعیت ثبت شد — در صورت نیاز متن بالا را ویرایش کنید.
                      </span>
                    )}
                    {locationStatus === 'error' && locationError && (
                      <span style={{ color: '#B45309', fontWeight: 600 }}>{locationError}</span>
                    )}
                    {locationStatus === 'idle' && (
                      <span style={{ color: 'var(--theme-text-muted)' }}>
                        با شروع تایپ نام شعبه، موقعیت فعلی به‌صورت خودکار ثبت می‌شود.
                      </span>
                    )}

                    {mallCoords && (
                      <a
                        href={`https://www.google.com/maps?q=${mallCoords.lat},${mallCoords.lng}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                          color: '#207DA7',
                          fontWeight: 700,
                          textDecoration: 'none',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        مشاهده روی نقشه
                        <ExternalLink size={11} />
                      </a>
                    )}
                  </div>
                </div>
              )}

              {brandBranches.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }} role="group" aria-label="شعب این برند">
                  {brandBranches.map((br) => (
                    <button
                      key={br.id}
                      type="button"
                      onClick={() => pickBranch(br)}
                      style={{
                        padding: '6px 12px',
                        borderRadius: 'var(--radius-full)',
                        border: '1px solid var(--border-subtle)',
                        background: nameKey(branchName) === nameKey(br.branchName) ? 'var(--rs-color-brand-cyan)' : 'var(--theme-input-bg)',
                        color: nameKey(branchName) === nameKey(br.branchName) ? '#FFFFFF' : 'var(--theme-text-primary)',
                        fontSize: 12,
                        cursor: 'pointer',
                      }}
                    >
                      {br.branchName}{br.city ? ` · ${br.city}` : ''}
                    </button>
                  ))}
                </div>
              )}
              <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 10 }}>
                {brandBranches.length ? 'یکی از شعب بالا را انتخاب کنید یا نام شعبهٔ جدید را بنویسید؛ شعبهٔ جدید به فهرست شعب این برند اضافه می‌شود.' : 'این برند هنوز شعبه‌ای ندارد؛ نام شعبه را بنویسید تا به فهرست اضافه شود.'}
              </p>
            </div>
          )}

          {/* ================================================================ */}
          {/* STEP 4: BUSINESS TYPE OR MALL SCALE */}
          {/* ================================================================ */}
          {step === 4 && (
            <div>
              <h2 className="wizard-step-heading">
                {assessmentType === 'STORE' ? 'چه سکتوری را ارزیابی می‌کنید؟' : 'مقیاس و رده مرکز خرید'}
              </h2>
              <p className="wizard-step-sub">
                {assessmentType === 'STORE'
                  ? 'سکتور فروشگاه را انتخاب کنید تا پرسشنامه متناسب ساخته شود.'
                  : 'مقیاس مرکز خرید را انتخاب کنید تا شاخص‌های متناسب اعمال شوند.'}
              </p>

              {assessmentType === 'STORE' ? (
                <div className="wizard-sector-grid">
                  {([
                    { code: 'Fashion', label: 'پوشاک', Icon: Shirt, photo: '/images/sector-fashion.jpg' },
                    { code: 'Shoe_Bag', label: 'کیف و کفش', Icon: ShoppingBag, photo: '/images/sector-shoe-bag.jpg' },
                    { code: 'Watch_Jewelry', label: 'ساعت، طلا، نقره و جواهرات', Icon: Gem, photo: '/images/sector-watch-jewelry.jpg' },
                    { code: 'FMCG', label: 'کالاهای تندگردش (سوپرمارکت و هایپرمارکت)', Icon: ShoppingCart, photo: '/images/sector-fmcg.jpg' },
                    { code: 'F_B', label: 'رستوران و کافه', Icon: UtensilsCrossed, photo: '/images/sector-fb.jpg' },
                    { code: 'Hardware', label: 'فروشگاه سخت‌افزار و ابزارآلات', Icon: Hammer, photo: '/images/sector-hardware.jpg' },
                    { code: 'Homeware', label: 'لوازم خانگی', Icon: Sofa, photo: '/images/sector-homeware.jpg' },
                    { code: 'Beauty_Cosmetics', label: 'آرایشی و زیبایی', Icon: Sparkles, photo: '/images/sector-beauty.jpg' },
                    { code: 'Electronics', label: 'الکترونیک و دیجیتال', Icon: Smartphone, photo: '/images/sector-electronics.jpg' },
                    { code: 'Entertainment', label: 'سرگرمی و اسباب‌بازی', Icon: Gamepad2, photo: '/images/sector-entertainment.jpg' },
                    { code: 'Sports', label: 'فروشگاه کالای ورزشی', Icon: Dumbbell, photo: '/images/sector-sports.jpg' },
                    { code: 'Specialty', label: 'فروشگاه‌های تخصصی', Icon: Store, photo: '/images/sector-specialty.jpg' },
                    { code: 'Services', label: 'فروشگاه خدماتی', Icon: Handshake, photo: '/images/sector-services.jpg' },
                  ] as const).map((bt) => {
                    const isSelected = businessType === bt.code;
                    const Icon = bt.Icon;
                    return (
                      <button
                        key={bt.code}
                        type="button"
                        onClick={() => setBusinessType(bt.code as BusinessTypeCode)}
                        aria-pressed={isSelected}
                        className={`wizard-sector-card ${bt.photo ? 'wizard-sector-card--photo' : ''} ${isSelected ? 'is-selected' : ''}`}
                      >
                        <span className="wizard-sector-card__radio" aria-hidden="true">
                          {isSelected && <Check size={12} strokeWidth={3} />}
                        </span>
                        {bt.photo ? (
                          <img src={bt.photo} alt="" className="wizard-sector-card__img" />
                        ) : (
                          <span className="wizard-sector-card__icon" aria-hidden="true">
                            <Icon size={26} strokeWidth={1.75} />
                          </span>
                        )}
                        <span className="wizard-sector-card__label">{bt.label}</span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {([
                    { code: 'SM', label: 'مرکز خرید محلی / پایه', sub: 'پارکینگ و خدمات ساده', Icon: Store, accent: '#0F766E', tint: '#ECFDF5' },
                    { code: 'Neighborhood', label: 'مرکز تجاری محله‌ای', sub: 'تأمین روزمره با تنوع متوسط', Icon: Building, accent: '#0284C7', tint: '#F0F9FF' },
                    { code: 'Community', label: 'مرکز خرید منطقه‌ای', sub: 'خدمات کامل منطقه‌ای', Icon: Building2, accent: '#2563EB', tint: '#EFF6FF' },
                    { code: 'Regional', label: 'مرکز خرید منطقه‌ای بزرگ', sub: 'مگامال کامل با پارکینگ ۲۱ گانه', Icon: Landmark, accent: '#1D4ED8', tint: '#E5F3F9' },
                    { code: 'Super_Regional', label: 'ابر مرکز خرید فرامنطقه‌ای', sub: 'کامل‌ترین مقیاس تجاری و رفاهی', Icon: Globe, accent: '#173A54', tint: '#E6EDF3' },
                  ] as const).map((mt) => {
                    const isSelected = mallType === mt.code;
                    const Icon = mt.Icon;
                    return (
                      <button
                        key={mt.code}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => setMallType(mt.code as MallTypeCode)}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 12,
                          padding: '12px 14px',
                          borderRadius: 12,
                          border: `1.5px solid ${isSelected ? '#2789B5' : '#D0DFE9'}`,
                          background: isSelected ? '#EAF6FC' : '#FFFFFF',
                          color: '#172F46',
                          textAlign: 'right',
                          cursor: 'pointer',
                          transition: 'all 150ms ease',
                          boxShadow: isSelected ? '0 2px 10px rgba(39, 137, 181, 0.14)' : 'none',
                        }}
                      >
                        <span
                          aria-hidden="true"
                          style={{
                            width: 44,
                            height: 44,
                            borderRadius: 11,
                            background: isSelected ? '#2789B5' : mt.tint,
                            color: isSelected ? '#FFFFFF' : mt.accent,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0,
                            transition: 'all 150ms ease',
                          }}
                        >
                          <Icon size={22} strokeWidth={1.85} />
                        </span>
                        <span style={{ flex: 1, minWidth: 0 }}>
                          <strong style={{ fontSize: 13.5, fontWeight: 800, display: 'block', color: '#173A54' }}>
                            {mt.label}
                          </strong>
                          <span style={{ fontSize: 11.5, color: '#607586', display: 'block', marginTop: 2 }}>
                            {mt.sub}
                          </span>
                        </span>
                        <span
                          aria-hidden="true"
                          style={{
                            width: 22,
                            height: 22,
                            borderRadius: '50%',
                            border: `1.5px solid ${isSelected ? '#2789B5' : '#C2D3DF'}`,
                            background: isSelected ? '#2789B5' : 'transparent',
                            color: '#FFFFFF',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0,
                          }}
                        >
                          {isSelected && <Check size={13} strokeWidth={3} />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ================================================================ */}
          {/* STEP 5: LOCATION CONTEXT */}
          {/* ================================================================ */}
          {step === 5 && (
            <div>
              <h2 style={{ fontSize: 17, fontWeight: 800, marginBottom: 6 }}>
                {assessmentType === 'MALL' ? 'مرحله ۵: موقعیت جغرافیایی مرکز خرید' : 'مرحله ۵: موقعیت مکانی فروشگاه'}
              </h2>
              <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 14 }}>
                {assessmentType === 'MALL'
                  ? 'موقعیت استقرار مرکز خرید نسبت به بافت شهری را انتخاب کنید.'
                  : isFb
                    ? 'نوع واحد، فرمت، نوع سرویس و داشتن فضای بیرونی را مشخص کنید؛ فقط شاخص‌هایی پرسیده می‌شوند که برای هر سه انتخاب اول در فایل اکسل ضربدر دارند.'
                    : 'موقعیت استقرار واحد را تعیین کنید تا شاخص‌های متناسب خیابانی یا درون مجتمع اعمال شوند.'}
              </p>

              {assessmentType === 'MALL' ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {([
                    {
                      code: 'URBAN_CORE',
                      label: 'داخل بافت شهری است',
                      Icon: Building2,
                      accent: '#0284C7',
                      tint: '#F0F9FF',
                    },
                    {
                      code: 'SUBURBAN_ACCESS',
                      label: 'خارج از شهر است ولی دسترسی شهری دارد',
                      Icon: Navigation,
                      accent: '#0F766E',
                      tint: '#ECFDF5',
                    },
                    {
                      code: 'HIGHWAY',
                      label: 'بین راهی است',
                      Icon: Route,
                      accent: '#173A54',
                      tint: '#E6EDF3',
                    },
                  ] as const).map((opt) => {
                    const isSelected = mallLocationType === opt.code;
                    const Icon = opt.Icon;
                    return (
                      <button
                        key={opt.code}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => setMallLocationType(opt.code)}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 12,
                          padding: '14px 14px',
                          borderRadius: 12,
                          border: `1.5px solid ${isSelected ? '#2789B5' : '#D0DFE9'}`,
                          background: isSelected ? '#EAF6FC' : '#FFFFFF',
                          color: '#172F46',
                          textAlign: 'right',
                          cursor: 'pointer',
                          transition: 'all 150ms ease',
                          boxShadow: isSelected ? '0 2px 10px rgba(39, 137, 181, 0.14)' : 'none',
                        }}
                      >
                        <span
                          aria-hidden="true"
                          style={{
                            width: 44,
                            height: 44,
                            borderRadius: 11,
                            background: isSelected ? '#2789B5' : opt.tint,
                            color: isSelected ? '#FFFFFF' : opt.accent,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0,
                            transition: 'all 150ms ease',
                          }}
                        >
                          <Icon size={22} strokeWidth={1.85} />
                        </span>
                        <span style={{ flex: 1, minWidth: 0 }}>
                          <strong style={{ fontSize: 13.5, fontWeight: 800, display: 'block', color: '#173A54' }}>
                            {opt.label}
                          </strong>
                        </span>
                        <span
                          aria-hidden="true"
                          style={{
                            width: 22,
                            height: 22,
                            borderRadius: '50%',
                            border: `1.5px solid ${isSelected ? '#2789B5' : '#C2D3DF'}`,
                            background: isSelected ? '#2789B5' : 'transparent',
                            color: '#FFFFFF',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0,
                          }}
                        >
                          {isSelected && <Check size={13} strokeWidth={3} />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : isFb ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  {([
                    { kind: 'type' as const, title: '۱. نوع واحد', list: FB_TYPES, value: fbType, set: (c: string) => setFbType(c as FbType) },
                    { kind: 'format' as const, title: '۲. فرمت (محل استقرار)', list: FB_FORMATS, value: fbFormat, set: (c: string) => setFbFormat(c as LocationContextCode) },
                    { kind: 'service' as const, title: '۳. نوع سرویس', list: FB_SERVICES, value: fbService, set: (c: string) => setFbService(c as FbService) },
                    {
                      kind: 'outdoor' as const,
                      title: '۴. آیا مجموعه بخش فضای بیرونی دارد؟',
                      list: FB_OUTDOOR,
                      value: fbOutdoor === undefined ? undefined : fbOutdoor ? 'YES' : 'NO',
                      set: (c: string) => setFbOutdoor(c === 'YES'),
                    },
                  ]).map((group) => (
                    <div key={group.kind}>
                      <strong style={{ fontSize: 13, display: 'block', marginBottom: 6 }}>{group.title}</strong>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        {group.list.map((opt) => (
                          <button
                            key={opt.code}
                            type="button"
                            aria-pressed={group.value === opt.code}
                            onClick={() => group.set(opt.code)}
                            style={{
                              padding: '10px 12px',
                              borderRadius: 'var(--rs-radius-control)',
                              border: `1.5px solid ${group.value === opt.code ? 'var(--rs-color-brand-cyan)' : 'var(--border-subtle)'}`,
                              background: group.value === opt.code ? 'rgba(0, 167, 242, 0.14)' : 'var(--theme-input-bg)',
                              color: 'var(--theme-text-primary)',
                              textAlign: 'right',
                              cursor: 'pointer',
                              transition: 'all 120ms ease',
                            }}
                          >
                            <strong style={{ fontSize: 13, display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                              <span>{opt.label}</span>
                              <span className="ltr-num" style={{ color: 'var(--rs-color-brand-cyan)' }}>{faDigits(fbOptionCount(group.kind, opt.code))} شاخص</span>
                            </strong>
                            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{opt.desc}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                  <p style={{ fontSize: 12, color: fbComplete ? 'var(--theme-text-primary)' : 'var(--text-muted)', margin: 0 }}>
                    {fbComplete
                      ? `با این انتخاب (${describeStoreFormat('F_B', locationContext, fbType, fbService, fbOutdoor)}): ${faDigits(previewIndicators.length)} شاخص پرسیده می‌شود. فقط شاخص‌هایی که در هر سه ستون انتخاب‌شده ضربدر دارند؛ بخش فضای بیرونی فقط در صورت داشتن آن.`
                      : 'هر چهار مورد را انتخاب کنید؛ عدد کنار هر گزینه تعداد شاخص‌ها با توجه به انتخاب‌های دیگر است.'}
                  </p>
                </div>
              ) : (
              <div className="wizard-loc-grid">
                {storeFormatsFor(assessmentType === 'STORE' ? businessType : undefined).map((lc) => {
                  const locImg =
                    lc.code === 'STREET_STORE' ? '/images/loc-street.jpg' :
                    lc.code === 'MALL_STORE' ? '/images/loc-mall.jpg' :
                    lc.code === 'SHOP_IN_SHOP' ? '/images/loc-sis.jpg' :
                    '/images/loc-kiosk.jpg';
                  return (
                    <button
                      key={lc.code}
                      type="button"
                      onClick={() => setLocationContext(lc.code as LocationContextCode)}
                      className={`wizard-loc-card ${locationContext === lc.code ? 'is-selected' : ''}`}
                    >
                      <img src={locImg} alt="" className="wizard-loc-card__img" />
                      <div className="wizard-loc-card__body">
                        <span className="wizard-loc-card__title">{lc.label}</span>
                        <span className="wizard-loc-card__desc">{lc.desc}</span>
                        <span className="wizard-loc-card__count">
                          {faDigits(formatCounts[lc.code] ?? 0)} شاخص
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
              )}
            </div>
          )}

          {/* ================================================================ */}
          {/* STEP 6: PHYSICAL ATTRIBUTES */}
          {/* ================================================================ */}
          {step === 6 && (
            <div>
              <h2 style={{ fontSize: 17, fontWeight: 800, marginBottom: 6 }}>
                {assessmentType === 'MALL'
                  ? 'مرحله ۶: امکانات و بخش‌های مرکز خرید'
                  : 'مرحله ۶: امکانات فیزیکی محل مورد ارزیابی'}
              </h2>
              <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 12 }}>
                {assessmentType === 'MALL'
                  ? `امکانات موجود در این مرکز خرید را انتخاب کنید تا چک‌لیست بر اساس آن فیلتر شود. (${faDigits(previewIndicators.length)} شاخص فعال)`
                  : 'امکانات موجود در این شعبه را تیک بزنید تا سؤالات بر اساس امکانات واقعی فیلتر شوند.'}
              </p>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 8 }}>
                {(assessmentType === 'MALL'
                  ? [
                      { key: 'has_parking', compat: 'hasParking', label: 'پارکینگ اختصاصی مرکز خرید', desc: 'کدهای PR01–PR21 در صورت عدم وجود حذف می‌شوند' },
                      { key: 'has_elevator', compat: 'hasElevator', label: 'آسانسور، پله‌برقی یا پله طبقات', desc: 'کدهای SL01–SL08 و IM01 در صورت عدم وجود حذف می‌شوند' },
                      { key: 'has_customer_toilet', compat: 'hasCustomerToilet', label: 'سرویس بهداشتی مشتریان', desc: 'کدهای WC01–WC08 در صورت عدم وجود حذف می‌شوند' },
                      { key: 'mall_food_court', compat: 'mallFoodCourt', label: 'فودکورت و رستوران‌ها', desc: 'کدهای FC01–FC12 در صورت عدم وجود حذف می‌شوند' },
                      { key: 'mall_kiosk', compat: 'mallKiosk', label: 'کیوسک و غرفه‌ها', desc: 'کدهای KI01–KI06 در صورت عدم وجود حذف می‌شوند' },
                      { key: 'mall_info_counter', compat: 'mallInfoCounter', label: 'کانتر اطلاعات و امور مشتریان (CRM)', desc: 'کدهای CR01–CR07 و IM04 در صورت عدم وجود حذف می‌شوند' },
                      { key: 'mall_mother_child_prayer', compat: 'mallMotherChildPrayer', label: 'اتاق مادر و کودک / نمازخانه', desc: 'کدهای WC07 و SE02 در صورت عدم وجود حذف می‌شوند' },
                      { key: 'mall_kids_area', compat: 'mallKidsArea', label: 'فضای بازی و نگهداری کودکان', desc: 'کد CA03 در صورت عدم وجود حذف می‌شود' },
                      { key: 'mall_ev_charging', compat: 'mallEvCharging', label: 'ایستگاه شارژ خودروی برقی (EV)', desc: 'کد PR20 در صورت عدم وجود حذف می‌شود' },
                      { key: 'mall_car_wash', compat: 'mallCarWash', label: 'کارواش', desc: 'کد ES01 در صورت عدم وجود حذف می‌شود' },
                      { key: 'mall_taxi_service', compat: 'mallTaxiService', label: 'تاکسی‌سرویس اختصاصی', desc: 'کد ES02 در صورت عدم وجود حذف می‌شود' },
                      { key: 'mall_first_aid', compat: 'mallFirstAid', label: 'اتاق کمک‌های اولیه / بهداری', desc: 'کد ES03 در صورت عدم وجود حذف می‌شود' },
                      { key: 'mall_atm_exchange', compat: 'mallAtmExchange', label: 'دستگاه خودپرداز (ATM) / صرافی', desc: 'کد ES04 در صورت عدم وجود حذف می‌شود' },
                      { key: 'mall_smart_locker', compat: 'mallSmartLocker', label: 'لاکر هوشمند', desc: 'کد RE07 در صورت عدم وجود حذف می‌شود' },
                      { key: 'mall_charging_station', compat: 'mallChargingStation', label: 'باکس / میز شارژ تلفن همراه', desc: 'کد RE09 در صورت عدم وجود حذف می‌شود' },
                    ]
                  : [
                      { key: 'has_window_display', compat: 'hasShowcase', label: 'ویترین شیشه‌ای و مانکن رو به بیرون', desc: 'کدهای FW02-06 در صورت عدم وجود حذف می‌شوند' },
                      { key: 'has_fitting_room', compat: 'hasFittingRoom', label: 'اتاق پرو لباس', desc: 'کدهای FFR02-06 در صورت عدم وجود حذف می‌شوند' },
                      { key: 'has_mannequins', compat: 'hasMannequins', label: 'مانکن‌های نمایشی داخل فروشگاه', desc: 'کدهای FMA در صورت عدم وجود حذف می‌شوند' },
                      { key: 'has_elevator', compat: 'hasElevator', label: 'آسانسور، پله‌برقی یا پله داخلی طبقات', desc: 'شاخص‌های دسترسی بین‌طبقه‌ای' },
                      { key: 'has_parking', compat: 'hasParking', label: 'پارکینگ اختصاصی مشتریان', desc: 'شاخص‌های پارکینگ فروشگاه' },
                      { key: 'has_customer_toilet', compat: 'hasCustomerToilet', label: 'سرویس بهداشتی در دسترس مشتریان', desc: 'رفاهیات بهداشتی داخلی' },
                      { key: 'has_checkout_counter', compat: undefined, label: 'صندوق', desc: 'شاخص‌های تسویه و صف' },
                      { key: 'has_anti_theft_gate', compat: undefined, label: 'گیت دزدگیر و سیستم امنیتی کالا', desc: 'حفاظت فیزیکی کالا' },
                    ]
                ).map((attr) => {
                  const isChecked =
                    assessmentType === 'MALL' && attributes[attr.key] === undefined
                      ? true
                      : Boolean(attributes[attr.key]);
                  return (
                    <div
                      key={attr.key}
                      onClick={() => toggleAttribute(attr.key, attr.compat)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '10px 14px',
                        borderRadius: 'var(--rs-radius-control)',
                        border: `1.5px solid ${isChecked ? 'var(--rs-color-success)' : 'var(--border-subtle)'}`,
                        background: isChecked ? 'rgba(45, 157, 120, 0.12)' : 'var(--bg-input)',
                        cursor: 'pointer',
                        transition: 'all 120ms ease',
                      }}
                    >
                      <div>
                        <strong style={{ fontSize: 13, display: 'block', color: isChecked ? 'var(--theme-text-primary)' : 'var(--text-muted)' }}>
                          {attr.label}
                        </strong>
                        <span style={{ fontSize: 11, color: 'var(--text-dim)' }}>
                          <CodeText>{attr.desc}</CodeText>
                        </span>
                      </div>
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => {}}
                        style={{ width: 18, height: 18, accentColor: 'var(--rs-color-success)', cursor: 'pointer' }}
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ================================================================ */}
          {/* STEP 8: PREVIEW & FINAL CONFIRMATION */}
          {/* ================================================================ */}
          {step === 7 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <CheckCircle2 color="#27997F" size={22} />
                  <h2 style={{ fontSize: 19, fontWeight: 800, color: '#172F46', margin: 0 }}>
                    پیش‌نمایش فرم و تأیید نهایی
                  </h2>
                </div>
                <p style={{ fontSize: 12.5, color: '#607586', margin: '6px 0 0' }}>
                  چک‌لیست بر اساس استانداردهای انتخاب‌شده آماده است. مشخصات زیر را بررسی و ارزیابی را شروع کنید.
                </p>
              </div>

              {/* Clean 3-card BI KPI Strip (removed «بخش سفر») */}
              <div className="bi-metrics" style={{ gridTemplateColumns: '1.25fr 1fr 1fr' }}>
                <article className="bi-metric is-hero">
                  <div className="bi-metric__head">
                    <span>کل شاخص‌ها</span>
                    <span className="bi-metric__icon"><CheckCircle2 size={15} /></span>
                  </div>
                  <strong className="ltr-num">{faDigits(previewIndicators.length)}</strong>
                  <small>آمادهٔ ارزیابی میدانی</small>
                </article>

                <article className="bi-metric">
                  <div className="bi-metric__head">
                    <span>{PHOTOS_REQUIRED ? 'عکس الزامی' : 'عکس توصیه‌شده'}</span>
                    <span className="bi-metric__icon"><Camera size={15} /></span>
                  </div>
                  <strong className="ltr-num">{faDigits(mandatoryPhotoCount)}</strong>
                  <small>مستندات تصویری</small>
                </article>

                <article className="bi-metric">
                  <div className="bi-metric__head">
                    <span>زمان تخمینی</span>
                    <span className="bi-metric__icon"><Clock size={15} /></span>
                  </div>
                  <strong className="ltr-num">~{faDigits(estimatedMinutes)}</strong>
                  <small>دقیقه برای تکمیل</small>
                </article>
              </div>

              {/* Structured Profile Summary Card */}
              <div
                style={{
                  background: '#FBFDFE',
                  border: '1px solid #D0DFE9',
                  borderRadius: 12,
                  overflow: 'hidden',
                }}
              >
                {[
                  {
                    label: 'محل و شعبه',
                    value: (
                      <strong style={{ color: '#172F46', fontSize: 13.5, unicodeBidi: 'plaintext' }}>
                        {brandName} — {branchName}
                      </strong>
                    ),
                  },
                  {
                    label: 'نوع ارزیابی',
                    value: (
                      <span
                        style={{
                          display: 'inline-block',
                          padding: '2px 10px',
                          borderRadius: 999,
                          background: '#E5F1F7',
                          color: '#207DA7',
                          fontSize: 12,
                          fontWeight: 700,
                        }}
                      >
                        {assessmentType === 'STORE' ? `فروشگاه ${profileLabel(businessType)}` : profileLabel(mallType)}
                      </span>
                    ),
                  },
                  {
                    label: 'موقعیت',
                    value: (
                      <span style={{ color: '#334E68', fontSize: 12.5 }}>
                        {assessmentType === 'STORE'
                          ? describeStoreFormat(businessType, locationContext, fbType, fbService)
                          : mallLocationType === 'URBAN_CORE'
                            ? 'داخل بافت شهری است'
                            : mallLocationType === 'SUBURBAN_ACCESS'
                              ? 'خارج از شهر است ولی دسترسی شهری دارد'
                              : 'بین راهی است'}
                      </span>
                    ),
                  },
                  ...(assessmentType === 'MALL' && (mallAddress.trim() || mallCoords)
                    ? [
                        {
                          label: 'لوکیشن ثبت‌شده',
                          value: (
                            <span style={{ color: '#334E68', fontSize: 12.5, display: 'inline-flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                              <span>{mallAddress.trim() || `${mallCoords?.lat.toFixed(5)}, ${mallCoords?.lng.toFixed(5)}`}</span>
                              {mallCoords && (
                                <a
                                  href={`https://www.google.com/maps?q=${mallCoords.lat},${mallCoords.lng}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  style={{ color: '#207DA7', fontWeight: 700, textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 3 }}
                                >
                                  نقشه
                                  <ExternalLink size={11} />
                                </a>
                              )}
                            </span>
                          ),
                        },
                      ]
                    : []),
                  ...(assessmentType === 'STORE'
                    ? [
                        {
                          label: 'قالب چک‌لیست',
                          value: (
                            <span style={{ color: '#334E68', fontSize: 12.5 }}>
                              {faDigits(previewIndicators.length)} شاخص · {profileLabel(businessType)} ·{' '}
                              {describeStoreFormat(businessType, locationContext, fbType, fbService, fbOutdoor)}
                            </span>
                          ),
                        },
                      ]
                    : []),
                ].map((row, i, arr) => (
                  <div
                    key={row.label}
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '140px 1fr',
                      gap: 12,
                      alignItems: 'center',
                      padding: '12px 16px',
                      borderBottom: i < arr.length - 1 ? '1px solid #E5EEF3' : 'none',
                    }}
                  >
                    <span style={{ fontSize: 12, color: '#607586', fontWeight: 600 }}>{row.label}</span>
                    <div style={{ textAlign: 'right' }}>{row.value}</div>
                  </div>
                ))}
              </div>

              {/* Persistence Checkbox */}
              <div
                style={{
                  background: '#F0F7FB',
                  border: '1px solid #C8DCE8',
                  borderRadius: 10,
                  padding: '12px 16px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  cursor: 'pointer',
                  userSelect: 'none',
                }}
                onClick={() => setSaveToDirectory(!saveToDirectory)}
              >
                <input
                  type="checkbox"
                  checked={saveToDirectory}
                  onChange={(e) => setSaveToDirectory(e.target.checked)}
                  style={{ width: 17, height: 17, accentColor: '#173A54', cursor: 'pointer', margin: 0 }}
                />
                <div style={{ flex: 1 }}>
                  <strong style={{ fontSize: 12.5, color: '#172F46', display: 'block' }}>
                    ذخیره و به‌روزرسانی مشخصات این فروشگاه در دیتابیس
                  </strong>
                  <span style={{ fontSize: 11.5, color: '#607586' }}>
                    در دفعات بعدی می‌توانید این فروشگاه را با ۱ کلیک انتخاب و فرم‌ها را سریعاً تکمیل کنید.
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Wizard Navigation Controls */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginTop: 20,
            paddingTop: 14,
            borderTop: '1px solid var(--theme-card-border)',
            gap: 10,
          }}
        >
          {step > 1 ? (
            <button
              type="button"
              onClick={() => setStep((s) => (skipFacilities && s === 7 ? 5 : Math.max(1, s - 1)))}
              className="btn-secondary"
              style={{ minHeight: 44, padding: '8px 16px', fontSize: 13 }}
            >
              <ArrowRight size={16} />
              مرحله قبل
            </button>
          ) : onCancel ? (
            <button
              type="button"
              onClick={onCancel}
              className="btn-secondary"
              style={{ minHeight: 44, padding: '8px 16px', fontSize: 13 }}
            >
              انصراف
            </button>
          ) : (
            <div />
          )}

          {step < 7 ? (
            <button
              type="button"
              onClick={() => setStep((s) => (skipFacilities && s === 5 ? 7 : Math.min(7, s + 1)))}
              // Brand and branch are required: a visit without them cannot be saved.
              disabled={(step === 2 && !brandName.trim()) || (step === 3 && !branchName.trim()) || (step === 5 && isFb && !fbComplete)}
              className="btn-primary"
              style={{ minHeight: 44, padding: '8px 18px', fontSize: 13 }}
            >
              گام بعدی
              <ArrowLeft size={16} />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleStart}
              disabled={!previewIndicators.length}
              title={previewIndicators.length ? undefined : 'شاخصی برای این فروشگاه در برنامه نیست؛ از «بانک شاخص‌ها» شاخص اضافه کنید.'}
              className="btn-primary"
              style={{
                background: 'var(--rs-color-action-primary)',
                minHeight: 44,
                padding: '8px 20px',
                fontSize: 13,
                boxShadow: '0 4px 16px rgba(0, 125, 170, 0.35)',
              }}
            >
              <CheckCircle2 size={16} />
              شروع ارزیابی
            </button>
          )}
        </div>
        </div>
      </div>

      {assessmentType === 'MALL' && mapPickerOpen && (
        <Suspense fallback={null}>
          <MallMapPicker
            initialCoords={mallCoords}
            initialQuery={brandName && branchName && branchName !== MALL_NO_BRANCH_LABEL ? `${brandName} ${branchName}` : brandName || ''}
            onConfirm={({ lat, lng, address }) => {
              manualAddressEditedRef.current = false;
              setMallCoords({ lat, lng });
              setMallAddress(address);
              setLocationStatus('ready');
              setLocationError(null);
              setMapPickerOpen(false);
            }}
            onClose={() => setMapPickerOpen(false)}
          />
        </Suspense>
      )}
    </div>
  );
};
