import { useEffect, useRef, useState } from "react";
import { Capacitor } from "@capacitor/core";
import Dashboard from "./components/Dashboard";
import CustomerPage from "./components/CustomerPage";
import ExpensePage from "./components/ExpensePage";
import { expensePartyIds, expenseTotal, isExpenseGroup } from "./data/expense";
import { applyRecurring, ymd } from "./data/recurring";
import KasaPage from "./components/KasaPage";
import NewCustomerPage from "./components/NewCustomerPage";
import NewProductPage from "./components/NewProductPage";
import ProductPage from "./components/ProductPage";
import {
  moveTxDescription,
  CASH_SALE_PARTY,
  isCustomerReturn,
  sampleMoves,
  sampleProducts,
  sampleStockTabs,
  type Product,
  type StockMove,
  type StockTab,
  stockValue,
} from "./data/stock";
import { currencyDecimals, money } from "./lib/format";
import MenuDrawer from "./components/MenuDrawer";
import { useDesktop } from "./lib/desktop";
import ProfilePage from "./components/ProfilePage";
import AccountsPage from "./components/AccountsPage";
import ReportsPage from "./components/ReportsPage";
import NotesPage from "./components/NotesPage";
import ContactsPage from "./components/ContactsPage";
import BusinessRequestsPage from "./components/BusinessRequestsPage";
import { ensureOwnerBusiness, listChangeNotices, listPendingRequests, myBusinesses, myMembership, myRequestStatus, ownerInfo, type Membership, type MyBusiness } from "./lib/cloud";
import PhonePrompt, { markPhonePromptDismissed, phonePromptDismissedToday } from "./components/PhonePrompt";
import WaitingScreen from "./components/WaitingScreen";
import SettingsPage from "./components/SettingsPage";
import SupportPage from "./components/SupportPage";
import PrivacyPage from "./components/PrivacyPage";
import PlansPage from "./components/PlansPage";
import TermsPage from "./components/TermsPage";
import ArchivePage from "./components/ArchivePage";
import NewBusinessPage from "./components/NewBusinessPage";
import { trackEvent } from "./lib/tapTrack";
import { haptic } from "./lib/haptics";
import JoinBusinessPage from "./components/JoinBusinessPage";
import TeamPage from "./components/TeamPage";
import TeamMemberPage from "./components/TeamMemberPage";
import type { TeamPerson } from "./lib/cloud";
import { renameBusiness } from "./lib/cloud";
import { migrateLocalWorkspaces } from "./lib/migrate";
import { CURRENT_PLAN, LIMITS, canAddItem, canAddTab, onPlanChange, type LimitKind, type Plan } from "./lib/plan";
import LimitSheet, { PricePrefetch } from "./components/LimitSheet";
import { itemsLimitText, type LimitSubject } from "./lib/limitText";
import { purchasesAvailable } from "./lib/purchases";
import { reportUnfinishedPurchase } from "./lib/purchaseLog";
import { syncPlanFromServer } from "./lib/entitlement";
import { businessPlan, deleteMyAccount, pull, refreshOwnerPlan } from "./lib/cloud";
import { businessList, listWorkspaces } from "./lib/storage";
import { captureHome } from "./lib/homeSnapshot";
import { activeWorkspace, MAIN_WORKSPACE } from "./lib/storage";
import type { TabInfo, TabType } from "./components/PartyTabs";
import {
  BUILTIN_GROUPS,
  DEFAULT_PROFILE,
  DEFAULT_SETTINGS,
  balanceOf,
  validTransactions,
  monthRange,
  initialAccounts,
  initialCustomers,
  initialNotes,
  initialSuppliers,
  initialTransactions,
  type AccountId,
  type Customer,
  type Group,
  type PartyKind,
  type Transaction,
} from "./data/mock";
import { setHapticsEnabled } from "./lib/haptics";
import type { MenuPage } from "./lib/menu";
import { useSwipeBack } from "./lib/useSwipeBack";
import { setCurrency } from "./lib/format";
import { getLanguage, locale, setLanguage, t, type Language } from "./lib/i18n";
import { setDarkHeader } from "./lib/theme";
import WelcomeSheet from "./components/WelcomeSheet";
import AuthScreen, { JOIN_AFTER_LOGIN_KEY } from "./components/AuthScreen";
import IntroSlides, { introDone, markIntroDone } from "./components/IntroSlides";
import AuthScreenWeb from "./components/AuthScreenWeb";
import { endGuide, GUIDE_KEY, startGuide } from "./components/Guide";
import { funnelDone, funnelStep, funnelStart } from "./lib/funnel";
import { AddPartyChoice, ContactsResult, ContactsTrim, GuideContacts, type ContactsOutcome } from "./components/AddPartySheet";
import { contactPickerAvailable, pickContacts, readContacts, type ContactBook, type PickedContact } from "./lib/contacts";
import { contactsToParties, listedIn } from "./lib/bulkContacts";
import ContactList from "./components/ContactList";
import { metaActive, metaLimitReached, metaRegistered } from "./lib/metaEvents";
import { AD_ATTRIBUTION_KEY, adAttributionSupported, appleAdToken } from "./lib/adAttribution";
import { sendAdAttribution } from "./lib/cloud";
import { appVersion } from "./lib/version";
import InviteCard from "./components/InviteCard";
import { cloudEnabled, DEVICE_LIMIT_NOTICE_KEY, heartbeat, loadSession, readRecoveryToken, signOut, syncAccountLanguage, type Session } from "./lib/cloud";
import { useCloudSync } from "./lib/useCloudSync";
import { clearStored, usePersistedState } from "./lib/storage";



/** Açık olan ekran. Tüm sekmeler (müşteriler, tedarikçiler, özel sekmeler) ana ekranda açılır. */
type View =
  | { name: "home" }
  | { name: "kasa"; account?: AccountId; back?: View }
  | { name: "menu"; page: MenuPage }
  | { name: "edit"; id: string; back: View }
  | { name: "party"; id: string; back?: View }
  | { name: "new"; kind: PartyKind }
  | { name: "product"; id: string; back?: View }
  | { name: "newProduct"; tabId: string }
  | { name: "editProduct"; id: string; back: View };

/**
 * Örnek kayıtlar yalnızca hesapsız (yerel) denemede gösterilir. Hesapla kullanımda uygulama boş başlar;
 * aksi halde yeni kurulan telefonda örnek veriler hesaba ve ekibe yazılabilirdi.
 */
const SAMPLE_DATA = !cloudEnabled;
/** iPhone ya da Android uygulaması mı (tarayıcıdaki web sürümü değil) */
// VITE_FORCE_APP_FLOW yalnızca otomatik testte verilir: uygulama akışı tarayıcıda denenebilsin diye
const NATIVE_APP = Capacitor.isNativePlatform() || import.meta.env.VITE_FORCE_APP_FLOW === "1";
/** İlk açılış panelinin arkasında gösterilen örnek müşteri ve tedarikçiler */
const SAMPLE_PARTIES = [...initialCustomers, ...initialSuppliers];

/**
 * Hesapsız deneme: yeni kullanıcı işletme adını yazınca uygulama hesap açılmadan kullanılır ve ilk müşteri
 * rehberi başlar. Rehber bitince (ya da atlanınca) telefon doğrulanır; açılan hesaba telefondaki kayıtlar yazılır.
 */
const TRIAL_KEY = "hesabim:deneme";
/** Ana sayfadaki "Müşterilerinizi ekleyin" kartı kapatıldıysa "1" */
const NEXT_STEP_KEY = "hesabim:adim-kapali";
function readFlag(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function writeFlag(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    /* depolama yoksa yalnızca bu oturumda geçerli */
  }
}

/** Telefondaki işletme verisinin hangi hesaba ait olduğu */
const DATA_OWNER_KEY = "hesabim:data-owner";
function dataOwner(): string | null {
  try {
    return localStorage.getItem(DATA_OWNER_KEY);
  } catch {
    return null;
  }
}
function setDataOwner(userId: string) {
  try {
    localStorage.setItem(DATA_OWNER_KEY, userId);
  } catch {
    /* depolama erişilemiyorsa kontrol atlanır */
  }
}

export default function App() {
  const [view, setView] = useState<View>({ name: "home" });
  // Sekmeler: Müşteriler, Tedarikçiler ve kullanıcının açtıkları
  const [groups, setGroups] = usePersistedState<Group[]>("groups", BUILTIN_GROUPS);
  // Ana ekranda hangi sekmenin listesi gösteriliyor; sayfalar arası gidip gelince korunur
  const [activeTab, setActiveTab] = useState<PartyKind>("customer");
  // Tüm kayıtlar tek listede tutulur; "kind" hangi sekmeye ait olduğunu belirtir
  const [storedParties, setParties] = usePersistedState<Customer[]>(
    "parties",
    SAMPLE_DATA ? [...initialCustomers, ...initialSuppliers] : [],
  );
  const [storedTransactions, setTransactions] = usePersistedState<Transaction[]>(
    "transactions",
    SAMPLE_DATA ? initialTransactions : [],
    validTransactions,
  );
  const [storedAccounts, setAccounts] = usePersistedState(
    "accounts",
    SAMPLE_DATA ? initialAccounts : initialAccounts.map((a) => ({ ...a, opening: 0 })),
  );
  const [storedProfile, setProfile] = usePersistedState(
    "profile",
    SAMPLE_DATA ? DEFAULT_PROFILE : { ...DEFAULT_PROFILE, name: "", owner: "" },
  );
  const [notes, setNotes] = usePersistedState("notes", SAMPLE_DATA ? initialNotes : []);
  // Stok: sekmeler, ürünler ve hareketler (eski sürümler bu listeleri tanımaz; sunucu korur)
  const [stockTabs, setStockTabs] = usePersistedState<StockTab[]>("stockTabs", SAMPLE_DATA ? sampleStockTabs : []);
  const [products, setProducts] = usePersistedState<Product[]>("products", SAMPLE_DATA ? sampleProducts : []);
  const [stockMoves, setStockMoves] = usePersistedState<StockMove[]>("stockMoves", SAMPLE_DATA ? sampleMoves : []);
  const [readIds, setReadIds] = usePersistedState<string[]>("readIds", []);
  const [storedSettings, setSettings] = usePersistedState("settings", DEFAULT_SETTINGS);
  // Eski kayıtlarda bulunmayan alanlar varsayılanla tamamlanır
  const settings = { ...DEFAULT_SETTINGS, ...storedSettings };
  // Alt bileşenler çizilmeden önce para birimi biçimi güncellenir
  setCurrency(settings.currency);
  // Yazı boyutu kök yazı boyutunu değiştirir; tüm metinler rem ile ölçeklenir
  document.documentElement.style.fontSize = { small: "16px", medium: "17px", large: "19px" }[settings.textSize] ?? "16px";
  const [drawerOpen, setDrawerOpen] = useState(false);
  // Geniş ekranda menü solda sabit durur (açılır pencere değil)
  const desktop = useDesktop(NATIVE_APP && view.name === "home");
  // Durum çubuğu (saat, pil): ana ekranın koyu üst kısmında açık renk, açık temalı sayfalarda koyu renk
  useEffect(() => {
    setDarkHeader(view.name === "home" && !drawerOpen && (!cloudEnabled || !!session || trial));
  });
  // Dil bu telefona özel; değişince tüm ekran yeni dille yeniden çizilir
  const [language, setLanguageState] = useState<Language>(getLanguage);
  const changeLanguage = (code: Language) => {
    void setLanguage(code).then(() => setLanguageState(code));
  };

  // Hesap ve bulut eşitleme: Supabase tanımlıysa giriş gerekir; değilse uygulama yalnızca bu cihazda çalışır
  const [session, setSession] = useState<Session | null>(() => (cloudEnabled ? loadSession() : null));
  // İlk açılış (yeni kurulum): tanıtım kartları gösterilmez; ölçüm başlar ve kurulum "açıldı" olarak işaretlenir
  // Yeni açılış yalnızca uygulamadadır (iPhone, Android). Web sürümü eski düzeninde kalır: tanıtım kartları,
  // işletme adı, rehber, telefon.
  const [introSeen, setIntroSeen] = useState<boolean>(() => {
    const seen = introDone();
    if (!seen && NATIVE_APP) {
      funnelStart();
      markIntroDone();
      return true;
    }
    return seen;
  });
  // Web: tanıtımdaki "Giriş yap" bağlantısıyla gelindiyse giriş ekranı açılır
  const [introSignin, setIntroSignin] = useState(false);
  // Hesapsız deneme sürüyor mu ve ilk müşteri rehberi bitti mi (bitince telefon doğrulaması istenir)
  const [trial, setTrial] = useState(() => cloudEnabled && readFlag(TRIAL_KEY) === "1");
  /** Açılış panelinde seçilen yol: giriş ya da ekibe katılma ekranı açılır (geri dönülünce panel yeniden görünür) */
  const [entry, setEntry] = useState<"signin" | "join" | null>(null);
  // İlk açılış panelinin arkasında ana ekran örnek kayıtlarla görünür. Örnekler yalnızca gösterilir: telefona
  // ya da hesaba yazılmaz; Üye ol, Giriş yap ya da Ekibe katıl seçilince kaybolur.
  const showSample =
    NATIVE_APP && cloudEnabled && !session && !trial && !entry && storedParties.length === 0 && storedTransactions.length === 0;
  const parties = showSample ? SAMPLE_PARTIES : storedParties;
  const transactions = showSample ? initialTransactions : storedTransactions;
  const accounts = showSample ? initialAccounts : storedAccounts;
  const profile = showSample ? { ...storedProfile, name: DEFAULT_PROFILE.name } : storedProfile;
  const [guideOver, setGuideOver] = useState(() => readFlag(GUIDE_KEY) === "bitti");
  /** Yeni hesap açıldıktan sonra bir kez: karşılama ve paket seçimi */
  const [welcome, setWelcome] = useState<"off" | "wait" | "plans">("off");
  // Müşteriler sayfası birkaç saniye görünsün, sonra paket seçimi açılsın
  useEffect(() => {
    const onGuideEnd = () => setGuideOver(true);
    window.addEventListener("hesabim:rehber-bitti", onGuideEnd);
    return () => window.removeEventListener("hesabim:rehber-bitti", onGuideEnd);
  }, []);
  // Rehberden toplu ekleme: + düğmesindeki seçim, ilk müşteri rehberinin son ekranı ve sonuç penceresi
  const [addChoice, setAddChoice] = useState<PartyKind | null>(null);
  const [guideContacts, setGuideContacts] = useState(false);
  const [picking, setPicking] = useState(false);
  /** iPhone'da rehber izni varsa açılan aramalı liste */
  const [contactBook, setContactBook] = useState<(ContactBook & { kind: PartyKind; inGuide: boolean }) | null>(null);
  const [contactsOutcome, setContactsOutcome] = useState<ContactsOutcome | null>(null);
  /** Kalan haktan fazla kişi seçildi: hangilerinin ekleneceği sorulur */
  const [contactsTrim, setContactsTrim] = useState<{ kind: PartyKind; people: Customer[]; duplicates: number; inGuide: boolean } | null>(null);
  /** "Hepsini ekle" için Premium'a gidildiğinde kalan kişiler: bu oturumda Premium alınırsa kendiliğinden eklenir */
  const [waitingContacts, setWaitingContacts] = useState<Customer[]>([]);
  // Karşılama (paketler) ekranı, üyelikten sonraki "rehberden ekle" teklifi kapanmadan açılmaz
  const contactsOffer = guideContacts || !!contactBook || !!contactsOutcome || !!contactsTrim;
  useEffect(() => {
    if (welcome !== "wait" || contactsOffer) return;
    const id = window.setTimeout(() => setWelcome("plans"), 4000);
    return () => window.clearTimeout(id);
  }, [welcome, contactsOffer]);
  // "Rehberden ekle" yalnızca kullanıcı + düğmesinden seçince açılır; rehberin sonunda kendiliğinden teklif edilmez.
  // Önceki sürümde teklif açıkken kapatılmış uygulamada rehber burada bitirilir.
  useEffect(() => {
    if (readFlag(GUIDE_KEY) === "kisiler") endGuide();
  }, []);
  // Hesap açıldı ama işletme adı ekranında uygulama kapatıldıysa deneme işareti kalmış olabilir: oturum varken silinir
  useEffect(() => {
    if (session && trial) {
      writeFlag(TRIAL_KEY, null);
      setTrial(false);
    }
  }, [session, trial]);
  // Önceki sürümlerden gelen oturumda telefondaki verinin sahibi bu hesaptır
  if (session && !dataOwner()) setDataOwner(session.userId);
  // Hesaba gönderilen e-postalar uygulamanın diliyle gelsin diye dil hesaba da yazılır
  const sessionUser = session?.userId;
  useEffect(() => {
    if (session) syncAccountLanguage(session, language).catch(() => undefined);
    // Oturum nesnesi her yenilemede değişir; yalnızca kişi veya dil değişince gönderilir
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionUser, language]);
  // Apple Ads kaynak ölçümü: iPhone'da oturum açıldığında bir kez, yüklemenin hangi Apple Ads kampanyasından
  // geldiği sunucuya bildirilir. Jeton alınamazsa ya da sunucuya ulaşılamazsa bir sonraki açılışta yeniden denenir.
  useEffect(() => {
    if (!session || readFlag(AD_ATTRIBUTION_KEY) || !adAttributionSupported()) return;
    let alive = true;
    void (async () => {
      const token = await appleAdToken();
      if (!token || !alive) return;
      const result = await sendAdAttribution(session, token, appVersion()).catch(() => "retry" as const);
      if (result === "done") writeFlag(AD_ATTRIBUTION_KEY, "1");
    })();
    return () => {
      alive = false;
    };
    // Oturum nesnesi her yenilemede değişir; yalnızca kişi değişince denenir
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionUser]);
  // E-postadaki şifre sıfırlama bağlantısından gelindiyse yeni şifre ekranı açılır
  const [recoveryToken, setRecoveryToken] = useState<string | null>(() => (cloudEnabled ? readRecoveryToken() : null));
  // Titreşim cihaza özgüdür; diğer ayarlar hesapla birlikte eşitlenir
  // Bu tercihler yalnızca bu cihazda kalır; ekip üyeleriyle paylaşılan işletme verisine yazılmaz
  const DEVICE_ONLY_SETTINGS = ["haptics", "textSize", "listSort"] as const;
  const syncSettings = (all: typeof settings) => {
    const rest: Record<string, unknown> = { ...all };
    for (const k of DEVICE_ONLY_SETTINGS) delete rest[k];
    return rest as Omit<typeof all, (typeof DEVICE_ONLY_SETTINGS)[number]>;
  };
  const snapshot = {
    groups,
    parties,
    transactions,
    accounts,
    profile,
    notes,
    readIds,
    settings: syncSettings(settings),
    stockTabs,
    products,
    stockMoves,
  };
  // Ana sayfadaki "Müşterilerinizi ekleyin" kartı kapatıldı mı (bu cihazda bir daha gösterilmez)
  const [nextStepHidden, setNextStepHidden] = useState(() => readFlag(NEXT_STEP_KEY) === "1");
  // Paket sınırı uyarısı: hangi sınırın dolduğu ve paketler sayfasında gösterilecek neden
  const [limitNotice, setLimitNotice] = useState<LimitKind | null>(null);
  const [planReason, setPlanReason] = useState<LimitKind | null>(null);
  // Kayıt sınırında listenin türü: uyarı "10 müşteri / tedarikçi / ürün / gider kalemi" diye yazılır
  const [limitSubject, setLimitSubject] = useState<LimitSubject>("record");
  // Sınır penceresinde Premium seçeneğine basıldıysa paketler sayfası o seçenekle ödemeyi kendisi başlatır
  const [planAutoBuy, setPlanAutoBuy] = useState<"yearly" | "monthly" | null>(null);
  // Önceki açılışta sonucu kaydedilemeyen satın alma denemesi varsa bir kez kaydedilir
  useEffect(() => {
    reportUnfinishedPurchase();
  }, []);
  // Telefon numarası doğrulanmamış hesaplara doğrulama ekranı; "Şimdilik vazgeç" bugün için kapatır (günde bir kez)
  const [phonePrompt, setPhonePrompt] = useState(false);
  useEffect(() => {
    if (!session || !cloudEnabled || welcome !== "off" || phonePromptDismissedToday()) return;
    let alive = true;
    ownerInfo(session)
      .then((r) => {
        if (alive && r !== "expired" && !r.hasPhone) setPhonePrompt(true);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [session, welcome]);
  // Reklam ölçümü: bu kurulumda açılan yeni hesap üç kayda (müşteri ya da tedarikçi) ulaşınca bir kez bildirilir.
  // Gider kalemleri, arşivdekiler ve otomatik açılan peşin satış kaydı sayılmaz.
  const cariCount = (() => {
    const expense = expensePartyIds(groups, parties);
    return parties.filter((p) => !expense.has(p.id) && !p.archived && p.id !== CASH_SALE_PARTY).length;
  })();
  useEffect(() => {
    if (session && cariCount >= 3) metaActive();
  }, [session, cariCount]);
  // Açık cihazı sunucuya bildirir: açılışta, sonra dakikada bir ve uygulama öne gelince
  useEffect(() => {
    if (!session) return;
    const beat = () => {
      if (document.visibilityState !== "visible") return;
      heartbeat(session)
        .then((r) => {
          if (!r) return;
          try {
            localStorage.setItem(
              DEVICE_LIMIT_NOTICE_KEY,
              r === "limit"
                ? t("Paketinizin cihaz sınırına ulaşıldı: hesabınız şu an başka bir cihazda açık. O cihazdan çıkış yapıp tekrar deneyin.")
                : t("Bu cihazda çıkış yapıldı: hesabınız paketinizin cihaz sınırına göre başka bir cihazda açıldı. Yeniden giriş yapabilirsiniz."),
            );
          } catch {
            /* uyarı yazılamasa da çıkış yapılır */
          }
          setSession(null);
        })
        .catch(() => undefined);
    };
    beat();
    const timer = window.setInterval(beat, 60_000);
    document.addEventListener("visibilitychange", beat);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", beat);
    };
  }, [session]);

  /**
   * Açılışın beklememesi için üyelik ve işletme listesi cihazda hatırlanır: uygulama bunlarla hemen açılır,
   * sunucudaki güncel hali arka planda okunur ve farklıysa onunla değiştirilir.
   */
  const cacheKey = (kind: "uyelik" | "isletmeler") => (session ? `hesabim:${kind}:${session.userId}` : null);
  const readCache = <T,>(kind: "uyelik" | "isletmeler"): T | undefined => {
    const key = cacheKey(kind);
    if (!key) return undefined;
    try {
      const raw = localStorage.getItem(key);
      return raw ? (JSON.parse(raw) as T) : undefined;
    } catch {
      return undefined;
    }
  };
  const writeCache = (kind: "uyelik" | "isletmeler", value: unknown) => {
    const key = cacheKey(kind);
    if (!key) return;
    try {
      if (value === null || value === undefined) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* depolama yoksa açılış eskisi gibi sunucuyu bekler */
    }
  };

  // Çalışma alanı: ana işletme, sunucudaki bir ortak işletme ya da yalnızca bu cihazdaki (eski) bir işletme
  const [serverBiz, setServerBiz] = useState<MyBusiness[] | null>(() => readCache<MyBusiness[]>("isletmeler") ?? null);
  const activeId = activeWorkspace();
  // Yerel işletme taşındıysa sunucudaki karşılığı kullanılır
  const localWs = listWorkspaces().find((w) => w.id === activeId);
  const serverKey = serverBiz?.some((b) => b.businessId === activeId) ? activeId : localWs?.serverId;
  const serverMine = serverBiz?.find((b) => b.businessId === serverKey) ?? null;
  const wsKind: "main" | "server" | "local" | "pending" =
    activeId === MAIN_WORKSPACE ? "main" : serverBiz === null ? "pending" : serverMine ? "server" : "local";
  const isMainWorkspace = wsKind === "main";
  const serverWs = wsKind === "main" || wsKind === "server";
  // Üyelik: undefined = henüz kontrol edilmedi, null = işletmesi yok (ana işletme için)
  // Yalnızca bir işletmeye bağlı (sahip ya da üye) üyelik hatırlanır; istek bekleyen kişi her açılışta sunucuyu bekler
  const [membership, setMembership] = useState<Membership | null | undefined>(() => readCache<Membership>("uyelik"));
  const [requestStatus, setRequestStatus] = useState<string | null>(null);
  const [recheck, setRecheck] = useState(0);
  // Ekiplerim: seçili üye (detay sayfası için)
  const [teamPerson, setTeamPerson] = useState<TeamPerson | null>(null);
  const effMembership: Membership | null | undefined =
    wsKind === "server" && serverMine ? { businessId: serverMine.businessId, role: serverMine.role } : membership;
  const memberReady =
    wsKind === "local" ? true : wsKind === "pending" ? false : effMembership !== undefined;
  // Yeni işletme yalnızca yetkili (sahip) tarafından açılabilir
  const canCreateBusiness = wsKind === "local" || effMembership === null || effMembership?.role === "owner";
  const waiting = isMainWorkspace && !!session && membership === null && requestStatus !== null;
  // Ekip üyesinin listesinde, bu cihazın ana işletmesi dışında kalan ortak işletmeler
  const serverBusinesses = (serverBiz ?? [])
    .filter((b) => b.role === "member" && b.businessId !== membership?.businessId)
    .map((b) => ({ id: b.businessId, name: b.name }));
  // Hesabın paketi sunucudan okunur: açılışta ve her girişte (arka planda, açılışı bekletmez)
  useEffect(() => {
    if (!session?.userId) return;
    void syncPlanFromServer();
    // Uygulamaya dönüldüğünde de (en fazla dakikada bir): onaylanan ya da yenilenen abonelik yansısın
    let last = Date.now();
    const onVisible = () => {
      if (document.visibilityState !== "visible" || Date.now() - last < 60_000) return;
      last = Date.now();
      void syncPlanFromServer();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [session?.userId]);
  // Paket değişince (satın alma, geri yükleme, sunucudan okuma) menü ve sınırlar hemen güncellenir
  const [, setPlanTick] = useState(0);
  useEffect(() => onPlanChange(() => setPlanTick((n) => n + 1)), []);
  // Rehberden seçilip sınıra takılan kişiler, Premium alınınca listeye eklenir
  const planNow = CURRENT_PLAN;
  useEffect(() => {
    if (planNow !== "premium" || waitingContacts.length === 0) return;
    setParties((prev) => {
      // Beklerken elle eklenmiş olan kişi ikinci kez yazılmaz
      const known = new Set(prev.flatMap((p) => [p.id, `${p.kind}:${p.name}`]));
      return [...prev, ...waitingContacts.filter((p) => !known.has(p.id) && !known.has(`${p.kind}:${p.name}`))];
    });
    setWaitingContacts([]);
  }, [planNow, waitingContacts]);
  // Ortak işletmede (üye olarak) liste ve sekme sınırları işletme sahibinin paketine göre uygulanır
  const [ownerPlan, setOwnerPlan] = useState<Plan | null>(null);
  const memberBusinessId = effMembership?.role === "member" ? effMembership.businessId : null;
  useEffect(() => {
    setOwnerPlan(null);
    if (!session || !memberBusinessId) return;
    let alive = true;
    const isPlan = (p: string | null): p is Plan => p === "free" || p === "pro" || p === "proplus" || p === "premium";
    // Son bilinen sahip paketi: sunucuya ulaşılamazsa üyeye yanlışlıkla ücretsiz paket sınırı uygulanmaz
    const cacheKey = `hesabim:sahip-paket:${memberBusinessId}`;
    try {
      const cached = localStorage.getItem(cacheKey);
      if (isPlan(cached)) setOwnerPlan(cached);
    } catch {
      /* depolama yoksa önbellek kullanılmaz */
    }
    void businessPlan(session, memberBusinessId).then(async (plan) => {
      if (!alive || !isPlan(plan)) return;
      setOwnerPlan(plan);
      try {
        localStorage.setItem(cacheKey, plan);
      } catch {
        /* önbellek yazılamazsa sorun değil */
      }
      // Sahibin paketi bitmiş görünüyorsa yenilenmiş olabilir; sunucu Apple'a tekrar sorar
      if (plan === "free") {
        const again = await refreshOwnerPlan(session, memberBusinessId).catch(() => null);
        if (alive && isPlan(again) && again !== "free") setOwnerPlan(again);
      }
    }).catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [session, memberBusinessId]);
  const limitPlan = ownerPlan ?? undefined;
  // Tüm verileri sıfırlayınca eşitleme duraklar; uygulama yeniden açılınca devam eder
  // Duraklatma yeniden açılışlarda da korunur; yalnızca hesaptan çekilince ya da çıkış yapınca kalkar
  const PAUSE_KEY = "hesabim:sync-paused";
  const [syncPaused, setSyncPausedState] = useState(() => {
    try {
      return localStorage.getItem(PAUSE_KEY) === "1";
    } catch {
      return false;
    }
  });
  const setSyncPaused = (paused: boolean) => {
    try {
      if (paused) localStorage.setItem(PAUSE_KEY, "1");
      else localStorage.removeItem(PAUSE_KEY);
    } catch {
      /* depolama erişilemiyorsa yalnızca oturum boyunca geçerli */
    }
    setSyncPausedState(paused);
  };
  // Bu hesabın bu işletmesi bu telefonda daha önce eşitlendi mi (useCloudSync'in sakladığı ortak veri var mı)
  const hasLocalCopy = (() => {
    if (!session || !memberReady) return false;
    try {
      return localStorage.getItem(`hesabim:base:${session.userId}:${effMembership?.businessId ?? "kisisel"}`) !== null;
    } catch {
      return false;
    }
  })();
  const sync = useCloudSync({
    session: serverWs && memberReady && !waiting && !syncPaused ? session : null,
    businessId: effMembership?.businessId ?? null,
    canSeed: effMembership?.role === "owner",
    snapshot,
    onExpired: () => setSession(null),
    apply: (d) => {
      const nextGroups = Array.isArray(d.groups) ? (d.groups as Group[]) : BUILTIN_GROUPS;
      const nextParties = Array.isArray(d.parties) ? (d.parties as Customer[]) : [];
      const nextTx = validTransactions(d.transactions);
      // Sunucudaki veride hesaplar yoksa açılış bakiyesi sıfır (örnek verideki tutarlar gerçek veriye karışmaz)
      const nextAccounts = Array.isArray(d.accounts) ? (d.accounts as typeof accounts) : initialAccounts.map((a) => ({ ...a, opening: 0 }));
      const nextProfile = { ...DEFAULT_PROFILE, name: "", owner: "", ...(d.profile as object) };
      const nextNotes = Array.isArray(d.notes) ? (d.notes as typeof notes) : [];
      const nextRead = Array.isArray(d.readIds) ? (d.readIds as string[]) : [];
      const nextStockTabs = Array.isArray(d.stockTabs) ? (d.stockTabs as StockTab[]) : [];
      const nextProducts = Array.isArray(d.products) ? (d.products as Product[]) : [];
      const nextMoves = Array.isArray(d.stockMoves) ? (d.stockMoves as StockMove[]) : [];
      // Cihaza özel tercihler (titreşim, yazı boyutu, liste sıralaması) uzaktaki veriyle değişmez
      const nextSettings = {
        ...DEFAULT_SETTINGS,
        ...(d.settings as object),
        haptics: settings.haptics,
        textSize: settings.textSize,
        listSort: settings.listSort,
      };
      setGroups(nextGroups);
      setParties(nextParties);
      setTransactions(nextTx);
      setAccounts(nextAccounts);
      setProfile(nextProfile);
      setNotes(nextNotes);
      setReadIds(nextRead);
      setSettings(nextSettings);
      setStockTabs(nextStockTabs);
      setProducts(nextProducts);
      setStockMoves(nextMoves);
      return {
        groups: nextGroups,
        parties: nextParties,
        transactions: nextTx,
        accounts: nextAccounts,
        profile: nextProfile,
        notes: nextNotes,
        readIds: nextRead,
        settings: syncSettings({ ...DEFAULT_SETTINGS, ...nextSettings }),
        stockTabs: nextStockTabs,
        products: nextProducts,
        stockMoves: nextMoves,
      };
    },
  });

  // Sabit giderler: zamanı gelen tarihler yazılır (açılışta, kayıt değişince ve gün dönünce).
  // Hesaplı kullanımda sunucudaki son veri gelmeden çalışmaz (eski veriyle çift kayıt yazılmasın).
  const [dayKey, setDayKey] = useState(() => ymd(new Date()));
  useEffect(() => {
    const tick = () => setDayKey(ymd(new Date()));
    const id = window.setInterval(tick, 60_000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);
  const recurReady = !session || !serverWs || syncPaused ? !waiting : sync.ready && memberReady && !waiting;
  useEffect(() => {
    if (!recurReady) return;
    const res = applyRecurring(parties, transactions, expensePartyIds(groups, parties), new Date(), t("Sabit gider"));
    if (!res) return;
    setParties(res.parties);
    if (res.added.length) {
      setTransactions((prev) => {
        const have = new Set(prev.map((tx) => tx.id));
        return [...prev, ...res.added.filter((tx) => !have.has(tx.id))];
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [parties, groups, dayKey, recurReady]);

  /** Yeni hesap boş bir çalışma alanıyla başlar (örnek veriler yalnızca yerel denemede görünür) */
  function emptyWorkspace(name: string) {
    setGroups(BUILTIN_GROUPS);
    setParties([]);
    setTransactions([]);
    setAccounts(initialAccounts.map((a) => ({ ...a, opening: 0 })));
    setProfile({ ...DEFAULT_PROFILE, name, owner: "", logo: "" });
    setNotes([]);
    setReadIds([]);
    setStockTabs([]);
    setProducts([]);
    setStockMoves([]);
    setActiveTab("customer");
  }

  /**
   * Hesabın planı, eşitleme işaretleri ve tüm işletmelerin verisi bu cihazdan silinir: aynı telefonda
   * giriş yapan bir sonraki hesap önceki hesabın işletmelerini görmez ve kendi hesabına taşımaz
   */
  function clearAccountData() {
    clearStored();
    try {
      localStorage.removeItem("hesabim:plan");
      localStorage.removeItem("hesabim:pending-transaction");
      localStorage.removeItem("hesabim:workspace");
      localStorage.removeItem("hesabim:workspaces");
      localStorage.removeItem(DATA_OWNER_KEY);
      Object.keys(localStorage)
        .filter(
          (k) =>
            k.startsWith("hesabim:dirty:") ||
            k.startsWith("hesabim:base:") ||
            k.startsWith("hesabim:v1:") ||
            k.startsWith("hesabim:uyelik:") ||
            k.startsWith("hesabim:isletmeler:"),
        )
        .forEach((k) => localStorage.removeItem(k));
    } catch {
      /* erişilemiyorsa sayfa yenilemesi yeterli */
    }
  }

  /** Bu telefonda sunucuya henüz gönderilmemiş değişiklik var mı (eşitleme işareti) */
  function hasUnsyncedChanges(): boolean {
    try {
      return Object.keys(localStorage).some((k) => k.startsWith("hesabim:dirty:") && localStorage.getItem(k) === "1");
    } catch {
      return false;
    }
  }

  async function logout() {
    // Gönderilmemiş kayıtlar çıkışta silinmesin: önce göndermeyi dene (en fazla ~8 sn), olmazsa kullanıcıya sor
    if (hasUnsyncedChanges() && session && !syncPaused) {
      await sync.syncNow().catch(() => undefined);
      for (let i = 0; i < 16 && hasUnsyncedChanges(); i++) await new Promise((r) => setTimeout(r, 500));
    }
    if (
      hasUnsyncedChanges() &&
      !window.confirm(t("Bu telefonda henüz gönderilmemiş kayıtlar var. Çıkış yaparsanız bu kayıtlar silinir. Yine de çıkılsın mı?"))
    ) {
      return;
    }
    setSyncPaused(false);
    signOut();
    clearAccountData();
    emptyWorkspace("");
    setDrawerOpen(false);
    setView({ name: "home" });
    setSession(null);
    // Paket bilgisi açılışta okunur; yenileme ile bir sonraki hesabın planı doğru gelir
    window.location.reload();
  }
  // Hesabı ve tüm verileri siler; yerel veriler de temizlenir
  async function deleteAccountNow() {
    if (!session) return;
    try {
      const r = await deleteMyAccount(session);
      if (r === "expired") {
        window.alert(t("Oturumunuz sona ermiş; yeniden giriş yapıp tekrar deneyin."));
        return;
      }
    } catch {
      window.alert(t("Hesap silinemedi; bağlantınızı kontrol edip tekrar deneyin."));
      return;
    }
    signOut();
    // Tanıtım işareti silinmez: hesap silinince tanıtım tekrar gösterilmez (yalnızca uygulama yeniden yüklenince)
    Object.keys(localStorage)
      .filter((k) => k.startsWith("hesabim:") && k !== "hesabim:tanitim")
      .forEach((k) => localStorage.removeItem(k));
    window.location.reload();
  }

  // Az önce eklenen kayıt; listede vurgulanır
  const [addedId, setAddedId] = useState<string | null>(null);

  useSwipeBack(true);

  useEffect(() => setHapticsEnabled(settings.haptics), [settings.haptics]);

  // Giriş yapan kişinin tüm ortak işletmeleri (sahip ve üye olarak)
  useEffect(() => {
    if (!session) return;
    let alive = true;
    const load = () =>
      myBusinesses(session)
        .then((r) => {
          if (alive && Array.isArray(r)) {
            setServerBiz(r);
            writeCache("isletmeler", r);
          }
        })
        .catch(() => undefined);
    void load();
    // Yetkili yeni bir işletme paylaştığında ya da erişimi kaldırdığında liste kendiliğinden güncellenir
    const timer = window.setInterval(load, 60_000);
    const onVisible = () => document.visibilityState === "visible" && void load();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      alive = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [session, recheck]);

  // Bu cihazdaki yerel işletmeler (sunucuda yoksa) bir kez sunucuya taşınır
  const migratedRef = useRef(false);
  useEffect(() => {
    if (!session || !serverBiz || migratedRef.current) return;
    migratedRef.current = true;
    void migrateLocalWorkspaces(session, serverBiz.map((b) => b.businessId))
      .then((changed) => {
        if (changed) setRecheck((n) => n + 1);
      })
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, serverBiz]);

  // Sahibin işletmesinin sunucudaki adı, yerelde girilen işletme adıyla eşitlenir (ekip listesinde görünür)
  useEffect(() => {
    if (!session || effMembership?.role !== "owner" || !profile.name.trim()) return;
    void renameBusiness(session, effMembership.businessId, profile.name).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, effMembership?.businessId, effMembership?.role, profile.name]);

  // Sahibin işletmesi sunucuda yoksa oluşturulur; ardından üyelik ve istek durumu okunur
  useEffect(() => {
    if (!session || !isMainWorkspace) return;
    let alive = true;
    let retryTimer = 0;
    (async () => {
      // Sorgu bağlantı hatasıyla başarısız olursa üyelik "yok" sayılmaz: cihazdaki son üyelik korunur
      // (veri yanlışlıkla kişisel alana yazılmaz, ekip üyesine gereksiz işletme açılmaz) ve 20 sn sonra yeniden denenir
      let failed = false;
      const fail = () => {
        failed = true;
        return null;
      };
      let m = await myMembership(session).catch(fail);
      if (m === "expired") {
        setSession(null);
        return;
      }
      let st = m || failed ? null : await myRequestStatus(session).catch(fail);
      if (st === "expired") st = null;
      if (failed) {
        if (alive) retryTimer = window.setTimeout(() => setRecheck((n) => n + 1), 20_000);
        return;
      }
      // Ekibe katılmak için istek göndermiş kişiye kendi işletmesi açılmaz; onay bekleme ekranını görür.
      // İsteği olmayan (ya da onaylanmış) kişinin işletmesi yoksa oluşturulur.
      if (!m && st !== "pending" && st !== "rejected") {
        await ensureOwnerBusiness(session, profile.name).catch(() => undefined);
        m = await myMembership(session).catch(fail);
        if (m === "expired") {
          setSession(null);
          return;
        }
        if (failed) {
          if (alive) retryTimer = window.setTimeout(() => setRecheck((n) => n + 1), 20_000);
          return;
        }
        st = null;
      }
      if (!alive) return;
      setMembership(m);
      writeCache("uyelik", m);
      setRequestStatus(st);
    })();
    return () => {
      alive = false;
      window.clearTimeout(retryTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, recheck]);

  // Menüdeki Bildirimler rozeti: yetkili olunan işletmelerdeki bekleyen katılma istekleri
  const [pendingCount, setPendingCount] = useState(0);
  useEffect(() => {
    if (!session) return;
    let alive = true;
    const check = () =>
      Promise.all([listPendingRequests(session), listChangeNotices(session)])
        .then(([reqs, changes]) => {
          if (!alive) return;
          const r = Array.isArray(reqs) ? reqs.length : 0;
          const c = Array.isArray(changes) ? changes.length : 0;
          setPendingCount(r + c);
        })
        .catch(() => undefined);
    void check();
    const timer = window.setInterval(check, 60_000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [session]);


  // Hesapsız deneme ve rehber sürüyorsa uygulama oturumsuz açılır (kayıtlar yalnızca bu telefonda)
  // Web: ilk açılışta kısa tanıtım (bir kez); giriş ekranından önce gösterilir
  if (!introSeen) {
    return (
      <IntroSlides
        onDone={(signin) => {
          setIntroSignin(!!signin);
          setIntroSeen(true);
        }}
      />
    );
  }
  // İlk açılış: uygulamanın kendi ana ekranı (boş işletme) açılır, üstünde üç seçenekli panel durur. Telefonda
  // kayıt varsa (oturumu kapanmış hesap) kayıtlar arkada görünmesin diye düz giriş ekranı kullanılır.
  const welcomeGate = showSample && !recoveryToken;
  if (cloudEnabled && !session && !(trial && !guideOver) && !welcomeGate) {
    const Auth = NATIVE_APP ? AuthScreen : AuthScreenWeb;
    return (
      <Auth
        mode={trial ? "verify" : "start"}
        start={
          NATIVE_APP
            ? trial
              ? undefined
              : entry === "signin"
                ? "signin-phone"
                : entry === "join"
                  ? "login"
                  : undefined
            : introSignin && !trial
              ? "signin-phone"
              : undefined
        }
        {...(NATIVE_APP && entry ? { onHome: () => setEntry(null) } : {})}
        trialBusiness={profile.name}
        onTrial={(name) => {
          emptyWorkspace(name);
          writeFlag(TRIAL_KEY, "1");
          startGuide();
          setGuideOver(false);
          setTrial(true);
          setView({ name: "home" });
        }}
        recoveryToken={recoveryToken}
        onRecoveryDone={() => {
          setRecoveryToken(null);
          window.history.replaceState(null, "", window.location.pathname);
        }}
        onSession={(next, info) => {
          // Ölçüm: ilk kurulum üyelikle ya da mevcut hesaba girişle tamamlandı (yalnızca adım adı gönderilir)
          funnelDone(info?.isNew ? "uye_oldu" : "giris_yapildi");
          // Oturum süresi dolduğu için çıkış yapılmadan giriş ekranına dönülmüş olabilir: telefondaki veri
          // başka bir hesaba aitse silinir ve uygulama temiz açılır (oturum kayıtlı kalır)
          if (dataOwner() && dataOwner() !== next.userId) {
            clearAccountData();
            setDataOwner(next.userId);
            window.location.reload();
            return;
          }
          setDataOwner(next.userId);
          // "Ekibe katıl"dan girildiyse ekibe katılma sayfası açılır; kendi işletme ve karşılama akışı başlamaz
          let joinNext = false;
          try {
            joinNext = sessionStorage.getItem(JOIN_AFTER_LOGIN_KEY) === "1";
            sessionStorage.removeItem(JOIN_AFTER_LOGIN_KEY);
          } catch {
            /* yoksayılır */
          }
          if (joinNext) {
            writeFlag(TRIAL_KEY, null);
            setTrial(false);
          } else if (trial) {
            // Denemeden gelindi: telefondaki kayıtlar korunur. Yeni hesapta sunucuda veri olmadığı için ilk
            // eşitlemede hesaba yazılır; kayıtlı numarada hesabın kendi kayıtları açılır. Rehber zaten bitti.
            writeFlag(TRIAL_KEY, null);
            setTrial(false);
            // İşletme adı üyelikten sonra yazıldı: denemedeki kayıtlar korunur, yalnızca ad işlenir
            if (info?.isNew && info.businessName.trim()) setProfile({ ...profile, name: info.businessName.trim() });
          } else {
            if (info?.isNew && !joinNext) emptyWorkspace(info.businessName);
            // Kendi işletmesini açan yeni hesapta ilk müşteri rehberi başlar (davetle katılan üyede başlamaz)
            if (info?.isNew && !joinNext && info.businessName) startGuide();
          }
          if (info?.isNew && !joinNext) {
            setWelcome("wait");
            // Reklam ölçümü: yeni hesap açıldı (yalnızca olay adı gönderilir)
            metaRegistered();
          }
          setEntry(null);
          setSession(next);
          setView(joinNext ? { name: "menu", page: "join" } : { name: "home" });
        }}
      />
    );
  }

  // Yükleme ekranı yalnızca ana işletmede, bulut verisi beklenirken gösterilir
  if (session && serverWs && waiting) {
    return (
      <WaitingScreen
        session={session}
        status={requestStatus}
        onRecheck={() => setRecheck((n) => n + 1)}
        onOwnBusiness={async () => {
          await ensureOwnerBusiness(session, "");
          setRecheck((n) => n + 1);
        }}
        onLogout={logout}
      />
    );
  }

  if (session && wsKind === "pending") {
    return <div className="sync-loading">{t("Verileriniz getiriliyor…")}</div>;
  }

  if (session && serverWs && !memberReady) {
    return <div className="sync-loading">{t("Verileriniz getiriliyor…")}</div>;
  }

  // Eşitleme duraklatılmışsa (tüm verileri sil sonrası) yükleme ekranı beklenmez. Bu işletmenin verisi
  // bu telefonda daha önce eşitlendiyse de beklenmez: son veri hemen gösterilir, güncellemesi arka planda gelir.
  if (session && serverWs && !sync.ready && !syncPaused && !hasLocalCopy) {
    return <div className="sync-loading">{t("Verileriniz getiriliyor…")}</div>;
  }

  // Silinmiş bir sekme etkin kalmasın
  const currentTab = groups.some((g) => g.id === activeTab) || stockTabs.some((g) => g.id === activeTab)
    ? activeTab
    : "customer";
  const stockActive = stockTabs.some((g) => g.id === currentTab);
  const productsOf = (tabId: string) => products.filter((p) => p.tabId === tabId);
  /** Toplam sekme sayısı (paket sınırı cari ve stok sekmelerini birlikte sayar) */
  const tabCount = groups.length + stockTabs.length;
  // Arşivdeki kayıtlar ana listede görünmez; analizler ise tüm kayıtları kullanmaya devam eder
  const membersOf = (kind: PartyKind) => parties.filter((p) => p.kind === kind && !p.archived);
  // Paket sınırı arşivlenmiş kayıtları da sayar (arşivleyip yenisini eklemek sınırı aşmasın)
  // Peşin satış kaydı otomatik açılır; paket sınırına sayılmaz
  const allOf = (kind: PartyKind) => parties.filter((p) => p.kind === kind && p.id !== CASH_SALE_PARTY);
  // İlk müşteri rehberi şu an ekranda mı (rehber sürerken ana sayfaya başka yönlendirme konmaz)
  const guideRunning = (() => {
    const s = readFlag(GUIDE_KEY);
    return s === "aktif" || s === "bakiye" || s === "kisiler";
  })();
  // "Müşterilerinizi ekleyin" kartı: işletme sahibinin Müşteriler sekmesinde üçten az müşteri varken görünür
  const showNextStep =
    !nextStepHidden &&
    !memberBusinessId &&
    welcome === "off" &&
    !guideRunning &&
    currentTab === "customer" &&
    membersOf("customer").filter((p) => p.id !== CASH_SALE_PARTY).length < 3;
  // Ücretsiz kullanım notu: etkin sekmede kayıt hakkının bitmesine üç ya da daha az kayıt kaldıysa görünür
  const tabUsed = stockActive ? productsOf(currentTab).length : allOf(currentTab).length;
  const tabMax = LIMITS[limitPlan ?? CURRENT_PLAN].itemsPerTab;
  const showUsage = !memberBusinessId && welcome === "off" && !guideRunning && Number.isFinite(tabMax) && tabUsed >= tabMax - 3;
  function setArchived(id: string, archived: boolean) {
    setParties((prev) => prev.map((p) => (p.id === id ? { ...p, archived: archived || undefined } : p)));
  }
  /** Gider sekmelerindeki kalemler: satış/alış grafiklerine ve raporlarına karışmaz */
  const expenseIds = expensePartyIds(groups, parties);
  const expenseActive = isExpenseGroup(groups, currentTab);
  /** Listenin kayıt türü (sınır metinleri için): özel sekmelerde genel "kayıt" kalır */
  const subjectOf = (kind: PartyKind): LimitSubject =>
    kind === "customer" ? "customer" : kind === "supplier" ? "supplier" : isExpenseGroup(groups, kind) ? "expense" : "record";
  const tabSubject: LimitSubject = stockActive ? "product" : subjectOf(currentTab);
  // Sınıra üç kayıt kala (kullanım notu görünür olunca) Premium fiyatları önceden istenir: sınır penceresi açılınca hazır olur.
  // (Bu noktadan önce erken dönüşler olduğu için kanca burada değil, PricePrefetch bileşeninde çalışır.)
  const prefetchPrices = showUsage && !memberBusinessId && CURRENT_PLAN === "free" && purchasesAvailable();
  const nonExpenseParties = parties.filter((p) => !expenseIds.has(p.id));
  const nonExpenseGroups = groups.filter((g) => g.type !== "expense");
  const tabs: TabInfo[] = [
    ...groups.map((g) => {
      const members = membersOf(g.id);
      if (g.type === "expense") {
        // Gider sekmesinde tutar: bu ayın gider toplamı (arşivdeki kalemlerin giderleri de dahil)
        const ids = new Set(parties.filter((p) => p.kind === g.id).map((p) => p.id));
        return { id: g.id, name: g.name, count: members.length, total: expenseTotal(transactions, ids, monthRange(0)), expense: true };
      }
      return {
        id: g.id,
        name: g.name,
        count: members.length,
        total: members.reduce((sum, m) => sum + balanceOf(transactions, m.id), 0),
      };
    }),
    ...stockTabs.map((g) => {
      const items = productsOf(g.id);
      return {
        id: g.id,
        name: g.name,
        count: items.length,
        total: items.reduce((sum, p) => sum + stockValue(p, stockMoves), 0),
        stock: true,
      };
    }),
  ];

  /** Kişi silinince stok hareketleri kalır (mal gerçekten çıktı/girdi), yalnızca kişi bağlantısı kaldırılır */
  function unlinkParties(ids: Set<string>) {
    if (ids.size === 0) return;
    setStockMoves((prev) =>
      prev.some((m) => m.partyId && ids.has(m.partyId))
        ? prev.map((m) =>
            m.partyId && ids.has(m.partyId) ? { ...m, partyId: undefined, txId: undefined, payTxId: undefined, account: undefined } : m,
          )
        : prev,
    );
  }

  /** Stok hareketi silinince cari hesaptaki bağlı işlem de silinir; ürün/sekme silinince işlemler kalır, bağlantı kalkar */
  function unlinkTransactions(moveIds: Set<string>) {
    if (moveIds.size === 0) return;
    setTransactions((prev) =>
      prev.some((t) => t.stockMoveId && moveIds.has(t.stockMoveId))
        ? prev.map((t) => {
            if (!t.stockMoveId || !moveIds.has(t.stockMoveId)) return t;
            const { stockMoveId: _drop, ...rest } = t;
            return rest;
          })
        : prev,
    );
  }

  function deleteProduct(id: string) {
    unlinkTransactions(new Set(stockMoves.filter((m) => m.productId === id).map((m) => m.id)));
    setStockMoves((prev) => prev.filter((m) => m.productId !== id));
    setProducts((prev) => prev.filter((p) => p.id !== id));
  }

  const newTxId = () => `t${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  /**
   * Hareketin cari hesaba yazılan işlemleri: satışta SATIŞ, alışta ALIŞ. Peşin satışta ayrıca aynı tutarda
   * seçilen kasa hesabına TAHSİLAT yazılır (peşin satış kaydının bakiyesi sıfır kalır, para kasaya girer).
   */
  function txsForMove(move: StockMove, saleId: string, payId: string): Transaction[] {
    const product = products.find((p) => p.id === move.productId);
    const back = isCustomerReturn(move.kind, move.reason);
    if (!product || !move.partyId || !move.price || (move.kind !== "SATIŞ" && move.kind !== "ALIŞ" && !back)) return [];
    // Tutar para biriminin kuruş basamağına yuvarlanır (yen: tam sayı, dinar: 3 hane)
    const scale = 10 ** currencyDecimals();
    const amount = Math.round(move.qty * move.price * scale) / scale;
    const description = moveTxDescription(product, move.qty, money.format(move.price), move.description);
    // Müşteri iadesi: müşterinin bakiyesi düşer (cari İADE, "Sattığım mal geri geldi")
    const sale: Transaction = {
      id: saleId,
      customerId: move.partyId,
      type: back ? "ALIŞ" : (move.kind as "SATIŞ" | "ALIŞ"),
      ...(back ? { sub: "İADE" as const } : {}),
      date: move.date,
      description,
      amount,
      stockMoveId: move.id,
    };
    if ((move.kind !== "SATIŞ" && !back) || !move.account) return [sale];
    // Peşin satışta para kasaya girer (TAHSİLAT); peşin satışın iadesinde kasadan çıkar (ÖDEME)
    return [
      sale,
      { id: payId, customerId: move.partyId, type: back ? "ÖDEME" : "TAHSİLAT", account: move.account, date: move.date, description, amount, stockMoveId: move.id },
    ];
  }

  /** Peşin satış kaydı yoksa oluşturulur (paket sınırına sayılmaz; bakiyesi hep sıfırdır) */
  function ensureCashSaleParty() {
    setParties((prev) =>
      prev.some((p) => p.id === CASH_SALE_PARTY)
        ? prev.map((p) => (p.id === CASH_SALE_PARTY && p.archived ? { ...p, archived: false } : p))
        : [...prev, { id: CASH_SALE_PARTY, kind: "customer", name: t("Peşin satış") }],
    );
  }

  /** Hareketi kaydeder, bağlı cari işlemlerini yazar ve kimliklerini harekette saklar */
  function linkMove(move: StockMove): { move: StockMove; txs: Transaction[] } {
    const txs = txsForMove(move, move.txId ?? newTxId(), move.payTxId ?? `${newTxId()}p`);
    const { txId: _t, payTxId: _p, ...base } = move;
    if (txs.length === 0) {
      // Cariye yazılamıyorsa (giriş/çıkış, fiyat ya da kişi yok) bağlantı alanları da kalkar
      const { partyId: _party, account: _account, ...rest } = base;
      return { move: rest, txs };
    }
    return {
      move: { ...base, txId: txs[0].id, ...(txs[1] ? { payTxId: txs[1].id } : {}), ...(txs[1] ? {} : { account: undefined }) },
      txs,
    };
  }

  function saveMove(move: StockMove) {
    if (move.partyId === CASH_SALE_PARTY) ensureCashSaleParty();
    const linked = linkMove(move);
    setStockMoves((prev) => [...prev, linked.move]);
    if (linked.txs.length) setTransactions((prev) => [...prev, ...linked.txs]);
  }

  /**
   * Hareket güncellenince bağlı işlemler yeniden yazılır. Artık cariye yazılamıyorsa (ör. fiyat ya da kişi kalktı)
   * bağlı işlemler silinir; yoksa müşterinin bakiyesinde stokla uyuşmayan bir satış/alış kalırdı.
   */
  function updateMove(move: StockMove) {
    if (move.partyId === CASH_SALE_PARTY) ensureCashSaleParty();
    const linked = linkMove(move);
    setStockMoves((prev) => prev.map((m) => (m.id === move.id ? linked.move : m)));
    setTransactions((prev) => [
      ...prev.filter((t) => t.stockMoveId !== move.id && t.id !== move.txId && t.id !== move.payTxId),
      ...linked.txs,
    ]);
  }

  function deleteMove(id: string) {
    const move = stockMoves.find((m) => m.id === id);
    setStockMoves((prev) => prev.filter((m) => m.id !== id));
    setTransactions((prev) => prev.filter((t) => t.stockMoveId !== id && (!move || (t.id !== move.txId && t.id !== move.payTxId))));
  }

  /** Cari hesaptan stok kaynaklı işlem silinince stok hareketi ve ona bağlı diğer işlem de silinir (stok geri gelir) */
  function deleteTransaction(id: string) {
    const tx = transactions.find((t) => t.id === id);
    if (tx?.stockMoveId) {
      deleteMove(tx.stockMoveId);
      setTransactions((prev) => prev.filter((t) => t.id !== id));
      return;
    }
    setTransactions((prev) => prev.filter((t) => t.id !== id));
  }

  // Yedek metni yalnızca Ayarlar açıkken üretilir (bütün veriyi her çizimde metne çevirmek uzun listelerde yavaşlatır)
  const backupText =
    view.name === "menu" && view.page === "settings"
      ? JSON.stringify(
          { version: 1, groups, parties, transactions, accounts, profile, notes, readIds, settings, stockTabs, products, stockMoves },
          null,
          2,
        )
      : "";

  /** Yedek metnini doğrular ve yükler; hata varsa mesajını döndürür */
  function restore(text: string): string | null {
    let data: Record<string, unknown>;
    try {
      data = JSON.parse(text);
    } catch {
      return t("Metin geçerli bir yedek değil.");
    }
    if (
      !data ||
      data.version !== 1 ||
      !Array.isArray(data.groups) ||
      !Array.isArray(data.parties) ||
      !Array.isArray(data.transactions) ||
      !Array.isArray(data.accounts)
    ) {
      return t("Bu bir Hesabım yedeği gibi görünmüyor.");
    }
    // Bozuk satırlar (kimliği, tarihi ya da tutarı olmayan) alınmaz: uygulamanın açılırken hata vermesini önler
    const isRow = (x: unknown): x is { id: string } => !!x && typeof x === "object" && typeof (x as { id?: unknown }).id === "string";
    const validTx = (x: unknown) =>
      isRow(x) &&
      typeof (x as { date?: unknown }).date === "string" &&
      typeof (x as { type?: unknown }).type === "string" &&
      typeof (x as { amount?: unknown }).amount === "number" &&
      Number.isFinite((x as unknown as { amount: number }).amount);
    data.groups = (data.groups as unknown[]).filter(isRow);
    data.parties = (data.parties as unknown[]).filter(isRow);
    data.transactions = (data.transactions as unknown[]).filter(validTx);
    data.accounts = (data.accounts as unknown[]).filter(isRow);
    setGroups(data.groups as Group[]);
    setParties(data.parties as Customer[]);
    setTransactions(data.transactions as Transaction[]);
    setAccounts(data.accounts as typeof accounts);
    setProfile({ ...DEFAULT_PROFILE, ...(data.profile as object) });
    setNotes(Array.isArray(data.notes) ? (data.notes as typeof notes) : []);
    setReadIds(Array.isArray(data.readIds) ? (data.readIds as string[]) : []);
    setSettings({ ...DEFAULT_SETTINGS, ...(data.settings as object) });
    setStockTabs(Array.isArray(data.stockTabs) ? (data.stockTabs as StockTab[]) : []);
    setProducts(Array.isArray(data.products) ? (data.products as Product[]) : []);
    setStockMoves(Array.isArray(data.stockMoves) ? (data.stockMoves as StockMove[]) : []);
    setActiveTab("customer");
    return null;
  }

  /** Hesaptaki veriyi çekip bu cihaza geri yükler; eşitleme duraklamışsa yeniden başlatır */
  /** Sunucudaki kaydın durumunu kısa metin olarak döner (tanılama için) */
  async function remoteStatus(): Promise<string> {
    if (!session) return t("Giriş yapılmadı");
    const remote = await pull(session, effMembership?.businessId ?? null);
    if (remote === "expired") return t("Oturum süresi dolmuş; yeniden giriş yapın");
    if (!remote) return t("Sunucuda kayıtlı veri yok");
    return t("Sunucuda kayıtlı veri var · son güncelleme {d}", { d: new Date(remote.updatedAt).toLocaleString(locale()) });
  }

  async function restoreFromAccount(): Promise<string | null> {
    if (!session) return t("Hesaba giriş yapılmamış.");
    const remote = await pull(session, effMembership?.businessId ?? null);
    if (remote === "expired") return t("Oturumunuzun süresi doldu, yeniden giriş yapın.");
    if (!remote) return t("Hesapta kayıtlı veri yok.");
    // Bulut verisi sürüm alanı olmadan saklanır; geri yükleme için sürüm eklenir
    const error = restore(JSON.stringify({ version: 1, ...remote.data }));
    if (!error) setSyncPaused(false);
    return error;
  }

  // Yalnızca bu cihazdaki veriyi siler; hesap açık kalır. Eşitleme duraklatılır ki boş veri buluta yazılmasın
  // ve silinen veri hemen geri gelmesin. Ayarlar'da "Hesaptan çek" ile veri geri gelir ve eşitleme sürer.
  function resetAll() {
    clearStored();
    if (session) setSyncPaused(true);
    // Sekmeler kalır, kayıtlar ve notlar boşalır; hesaplar sıfır bakiyeyle açılır
    setGroups(BUILTIN_GROUPS);
    setParties([]);
    setTransactions([]);
    setAccounts(initialAccounts.map((a) => ({ ...a, opening: 0 })));
    setProfile({ ...DEFAULT_PROFILE, name: "", owner: "" });
    setNotes([]);
    setReadIds([]);
    setSettings(DEFAULT_SETTINGS);
    setStockTabs([]);
    setProducts([]);
    setStockMoves([]);
    setActiveTab("customer");
  }

  function go(next: View) {
    // Ana ekrandan çıkarken son hâli saklanır; geri kaydırmada arkada görünsün
    if (view.name === "home") captureHome();
    setAddedId(null);
    // Sınır penceresinden gelen "ödemeyi başlat" isteği yalnızca o anki paketler sayfası için geçerlidir
    if (!(next.name === "menu" && next.page === "plans")) setPlanAutoBuy(null);
    setView(next);
  }

  /** Sekme değişince ekran aynı kalır; yalnızca alttaki liste değişir */
  function openTab(id: PartyKind) {
    setAddedId(null);
    setActiveTab(id);
  }

  /**
   * Paket sınırı dolunca: sahip paketler sayfasına gider. Ekip üyesi paket alsa da işe yaramaz
   * (sınır yetkilinin paketine bağlı), bu yüzden üyeye durum anlatılır.
   */
  function limitReached(kind: LimitKind = "items", subject: LimitSubject = tabSubject) {
    if (memberBusinessId) {
      window.alert(t("Bu işletmenin paket sınırına ulaşıldı. Daha fazlası için işletme yetkilisinin Premium'a geçmesi gerekir."));
      return;
    }
    // Reklam ölçümü: paket sınırına ulaşan kullanıcı (ekip kurma isteği sınır sayılmaz)
    if (kind !== "team") metaLimitReached();
    // Ürün ölçümü: uyarının kaç kez ve hangi sınırda gösterildiği (dokunma kaydı yalnızca basılan düğmeyi tutar)
    trackEvent("paket_siniri", `goster:${kind}`);
    setLimitSubject(subject);
    setLimitNotice(kind);
  }

  /** Sekmede kalan kayıt hakkı (Premium'da sonsuz) */
  const roomIn = (kind: PartyKind) => Math.max(0, LIMITS[limitPlan ?? CURRENT_PLAN].itemsPerTab - allOf(kind).length);

  /**
   * Rehberden kişi seçtirir. iPhone'da izin varsa aramalı liste açılır (sınırdan fazlası orada işaretlenemez);
   * izin yoksa ve Android'de sistemin kişi seçicisi açılır. Seçimden vazgeçilirse açık pencere olduğu gibi kalır.
   */
  async function addFromContacts(kind: PartyKind, inGuide = false, systemPicker = false) {
    if (picking) return;
    setPicking(true);
    const book = systemPicker ? null : await readContacts();
    if (book) {
      setPicking(false);
      // Ürün ölçümü: yalnızca liste açıldı mı; rehberden hiçbir bilgi gönderilmez
      trackEvent(inGuide ? "rehberden_tanitim" : "rehberden", `liste:${book.access}`);
      setContactBook({ ...book, kind, inGuide });
      return;
    }
    const picked = await pickContacts();
    setPicking(false);
    if (picked) takeContacts(picked, kind, inGuide);
  }

  /**
   * Seçilen kişileri kayda çevirir. Kalan haktan fazlası seçildiyse (sistemin seçicisi sınır koyamaz) hiçbiri
   * kendiliğinden atılmaz: hangilerinin ekleneceğini kullanıcı seçer.
   */
  function takeContacts(picked: PickedContact[], kind: PartyKind, inGuide: boolean) {
    setContactBook(null);
    const { fresh, duplicates } = contactsToParties(picked, kind, allOf(kind));
    setAddChoice(null);
    // Ürün ölçümü: yalnızca sayı; ad ya da numara gönderilmez
    trackEvent(inGuide ? "rehberden_tanitim" : "rehberden", `secilen:${picked.length}_yeni:${fresh.length}`);
    if (fresh.length > roomIn(kind)) {
      if (!memberBusinessId) metaLimitReached();
      setContactsTrim({ kind, people: fresh, duplicates, inGuide });
      return;
    }
    saveContacts(kind, fresh, duplicates, inGuide);
  }

  function saveContacts(kind: PartyKind, people: Customer[], duplicates: number, inGuide: boolean) {
    if (people.length) {
      setParties((prev) => [...prev, ...people]);
      setActiveTab(kind);
      haptic("success");
    }
    trackEvent(inGuide ? "rehberden_tanitim" : "rehberden", `eklenen:${people.length}`);
    if (inGuide || duplicates || !people.length) setContactsOutcome({ added: people.length, duplicates });
  }

  /** Rehberin son ekranı kapandı: rehber biter (hesapsız denemede ardından telefon doğrulaması gelir) */
  function finishGuideContacts() {
    setGuideContacts(false);
    funnelStep("rehber_bitti:kisiler", false);
    endGuide();
  }

  /** Paketler sayfasını açar; sınır penceresinde Premium seçeneğine basıldıysa ödeme orada kendiliğinden başlar */
  function openPlans(reason: LimitKind | null, autoBuy: "yearly" | "monthly" | null = null) {
    setPlanReason(reason);
    setLimitNotice(null);
    go({ name: "menu", page: "plans" });
    setPlanAutoBuy(autoBuy);
  }

  /** Hangi sınıra ulaşıldığını anlatan metin (uyarı penceresi ve paketler sayfasının üstünde aynı metin) */
  function limitText(kind: LimitKind): string {
    const p = LIMITS[limitPlan ?? CURRENT_PLAN];
    const n = (v: number) => (v === Infinity ? "∞" : String(v));
    switch (kind) {
      case "businesses":
        return t("{n} işletme hakkınızı doldurdunuz. Sınırsız işletme için Premium'a geçin.", { n: n(p.businesses) });
      case "tabs":
        return t("{n} sekme hakkınızı doldurdunuz. Sınırsız sekme için Premium'a geçin.", { n: n(p.tabs) });
      case "items":
        return itemsLimitText(limitSubject, n(p.itemsPerTab));
      case "team":
        return t("Ekip kurmak için Premium'a geçin.");
    }
  }

  /** Yeni sekme oluştur ve listesini göster */
  function createTab(name: string, type: TabType = "cari") {
    if (!canAddTab(tabCount, limitPlan)) {
      limitReached("tabs");
      return;
    }
    if (type === "stock") {
      const tab: StockTab = { id: `st${Date.now()}${Math.random().toString(36).slice(2, 6)}`, name };
      setStockTabs((prev) => [...prev, tab]);
      openTab(tab.id);
      return;
    }
    const group: Group = type === "expense" ? { id: `g${Date.now()}${Math.random().toString(36).slice(2, 6)}`, name, type: "expense" } : { id: `g${Date.now()}${Math.random().toString(36).slice(2, 6)}`, name };
    setGroups((prev) => [...prev, group]);
    openTab(group.id);
  }

  function renameTab(id: PartyKind, name: string) {
    if (stockTabs.some((g) => g.id === id)) {
      setStockTabs((prev) => prev.map((g) => (g.id === id ? { ...g, name } : g)));
      return;
    }
    setGroups((prev) => prev.map((g) => (g.id === id ? { ...g, name } : g)));
  }

  /**
   * Sekmeyi, içindeki kayıtları ve bu kayıtların işlemlerini siler.
   * Müşteriler ana ekranın parçası olduğu için sekme kalır, yalnızca içi boşaltılır.
   */
  function deleteTab(id: PartyKind) {
    if (stockTabs.some((g) => g.id === id)) {
      const doomedProducts = new Set(productsOf(id).map((p) => p.id));
      unlinkTransactions(new Set(stockMoves.filter((m) => doomedProducts.has(m.productId)).map((m) => m.id)));
      setStockMoves((prev) => prev.filter((m) => !doomedProducts.has(m.productId)));
      setProducts((prev) => prev.filter((p) => p.tabId !== id));
      setStockTabs((prev) => prev.filter((g) => g.id !== id));
      if (activeTab === id) setActiveTab("customer");
      return;
    }
    // Peşin satış kaydı Müşteriler boşaltılınca da kalır (peşin satışların kasaya giren parası silinmesin)
    const doomed = new Set(parties.filter((p) => p.kind === id && p.id !== CASH_SALE_PARTY).map((p) => p.id));
    unlinkParties(doomed);
    setParties((prev) => prev.filter((p) => !doomed.has(p.id)));
    setTransactions((prev) => prev.filter((t) => !doomed.has(t.customerId)));
    if (id === "customer") return;
    setGroups((prev) => prev.filter((g) => g.id !== id));
    if (activeTab === id) setActiveTab("customer");
  }

  // Ekranın kendisi; geniş ekranda solda sabit menüyle birlikte gösterilir
  const screen = (() => {
  if (view.name === "newProduct" || view.name === "editProduct") {
    const editing = view.name === "editProduct" ? products.find((p) => p.id === view.id) : undefined;
    const tabId = editing?.tabId ?? (view.name === "newProduct" ? view.tabId : "");
    const back: View = view.name === "editProduct" ? view.back : { name: "home" };
    return (
      <NewProductPage
        tabId={tabId}
        tabName={stockTabs.find((g) => g.id === tabId)?.name ?? ""}
        existingNames={productsOf(tabId)
          .filter((p) => p.id !== editing?.id)
          .map((p) => p.name)}
        initial={editing}
        unitLocked={!!editing && stockMoves.some((m) => m.productId === editing.id)}
        onBack={() => go(back)}
        onSave={(product, opening) => {
          if (editing) {
            setProducts((prev) => prev.map((p) => (p.id === product.id ? product : p)));
            go(back);
            return;
          }
          setProducts((prev) => [...prev, product]);
          if (opening) {
            setStockMoves((prev) => [
              ...prev,
              {
                id: `sm${Date.now()}${Math.random().toString(36).slice(2, 6)}`,
                productId: product.id,
                kind: "DEVİR",
                qty: opening,
                ...(product.buyPrice ? { price: product.buyPrice } : {}),
                date: new Date().toISOString(),
                description: t("Açılış"),
              },
            ]);
          }
          setAddedId(product.id);
          setActiveTab(tabId);
          setView({ name: "home" });
        }}
      />
    );
  }

  if (view.name === "product") {
    const product = products.find((p) => p.id === view.id);
    if (product) {
      const here: View = view;
      return (
        <ProductPage
          key={product.id}
          product={product}
          moves={stockMoves}
          parties={nonExpenseParties}
          groups={nonExpenseGroups}
          accounts={accounts}
          onSaveMove={saveMove}
          onUpdateMove={updateMove}
          onDeleteMove={deleteMove}
          onQuickAddParty={(kind, name) => {
            if (!canAddItem(allOf(kind).length, limitPlan)) {
              limitReached("items", subjectOf(kind));
              return null;
            }
            const party: Customer = { id: `${kind === "customer" ? "c" : "s"}${Date.now()}${Math.random().toString(36).slice(2, 6)}`, kind, name };
            setParties((prev) => [...prev, party]);
            return party;
          }}
          onOpenParty={(id) => go({ name: "party", id, back: here })}
          onEdit={() => go({ name: "editProduct", id: product.id, back: here })}
          onDelete={() => {
            deleteProduct(product.id);
            go(view.back ?? { name: "home" });
          }}
          onBack={() => go(view.back ?? { name: "home" })}
        />
      );
    }
  }

  if (view.name === "new") {
    const kind = view.kind;
    const group = groups.find((g) => g.id === kind);
    return (
      <NewCustomerPage
        kind={kind}
        expense={group?.type === "expense"}
        accounts={accounts}
        groupName={t(group?.name ?? "")}
        existingNames={membersOf(kind).map((p) => p.name)}
        onBack={() => setView({ name: "home" })}
        onSave={(party) => {
          setParties((prev) => [...prev, party]);
          setAddedId(party.id);
          setActiveTab(kind);
          setView({ name: "home" });
        }}
      />
    );
  }

  if (view.name === "edit") {
    const party = parties.find((p) => p.id === view.id);
    if (party) {
      const back = view.back;
      return (
        <NewCustomerPage
          kind={party.kind}
          expense={isExpenseGroup(groups, party.kind)}
          accounts={accounts}
          groupName={t(groups.find((g) => g.id === party.kind)?.name ?? "")}
          existingNames={membersOf(party.kind)
            .filter((p) => p.id !== party.id)
            .map((p) => p.name)}
          initial={party}
          onBack={() => go(back)}
          onSave={(updated) => {
            // Formda olmayan alanlar (arşiv durumu) korunur
            setParties((prev) => prev.map((p) => (p.id === updated.id ? { ...p, ...updated } : p)));
            go(back);
          }}
        />
      );
    }
  }

  if (view.name === "kasa") {
    return (
      <KasaPage
        accounts={accounts}
        initialAccount={view.account}
        parties={parties}
        transactions={transactions}
        onBack={() => go(view.back ?? { name: "home" })}
      />
    );
  }

  if (view.name === "menu") {
    const menu: View = { name: "menu", page: view.page };
    const toHome = () => go({ name: "home" });
    const openParty = (id: string) => go({ name: "party", id, back: menu });
    switch (view.page) {
      case "profile":
        return <ProfilePage profile={profile} onSave={setProfile} onBack={toHome} />;
      case "accounts":
        return (
          <AccountsPage
            accounts={accounts}
            transactions={transactions}
            onUpdateOpening={(id, opening) =>
              setAccounts((prev) => prev.map((a) => (a.id === id ? { ...a, opening } : a)))
            }
            onOpenKasa={(id) => go({ name: "kasa", account: id, back: menu })}
            onBack={toHome}
          />
        );
      case "reports":
        return (
          <ReportsPage
            parties={parties}
            expenseIds={expenseIds}
            transactions={transactions}
            accounts={accounts}
            businessName={profile.name}
            products={products}
            stockMoves={stockMoves}
            onOpenParty={openParty}
            onOpenProduct={(id) => go({ name: "product", id, back: view })}
            onBack={toHome}
          />
        );
      case "notes":
        return <NotesPage notes={notes} onChange={setNotes} onBack={toHome} />;
      case "archive":
        return (
          <ArchivePage
            parties={parties}
            groups={groups}
            onRestore={(id) => {
              // Arşivden geri alınan kayıt da listedeki kayıt sınırına sayılır
              const kind = parties.find((p) => p.id === id)?.kind;
              if (kind && !canAddItem(allOf(kind).length, limitPlan)) {
                limitReached("items", subjectOf(kind));
                return;
              }
              setArchived(id, false);
            }}
            onBack={toHome}
          />
        );
      case "contacts":
        return (
          <ContactsPage
            parties={nonExpenseParties}
            groups={nonExpenseGroups}
            onUpdateParty={(id, patch) =>
              setParties((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)))
            }
            onOpenParty={openParty}
            onNewParty={(kind) => {
              if (!canAddItem(allOf(kind).length, limitPlan)) {
                limitReached("items", subjectOf(kind));
                return;
              }
              setActiveTab(kind);
              go({ name: "new", kind });
            }}
            onBack={toHome}
          />
        );
      case "notifications":
        return (
          <BusinessRequestsPage onBack={toHome} />
        );
      case "settings":
        return (
          <SettingsPage
            settings={settings}
            language={language}
            onLanguage={changeLanguage}
            backupText={backupText}
            onChange={setSettings}
            account={
              session
                ? {
                    email: session.email,
                    session,
                    status: sync.status,
                    lastSync: sync.lastSync,
                    onSync: sync.syncNow,
                    paused: syncPaused,
                    onSignOut: logout,
                    onDeleteAccount: deleteAccountNow,
                  }
                : undefined
            }
            onRestore={(text) =>
              // Ekip üyesinin yüklediği yedek ortak işletmenin verisinin yerine geçer ve tüm ekibe gider; bunu yalnızca yetkili yapar
              effMembership?.role === "member"
                ? t("Ekip üyeleri yedek dosyası yükleyemez. Yedeği işletme yetkilisi yükleyebilir.")
                : restore(text)
            }
            onReset={resetAll}
            onRestoreFromAccount={restoreFromAccount}
            onRemoteStatus={remoteStatus}
            onBack={toHome}
            onOpenPrivacy={() => go({ name: "menu", page: "privacy" })}
            onOpenTerms={() => go({ name: "menu", page: "terms" })}
            onOpenSupport={() => go({ name: "menu", page: "support" })}
            onOpenPlans={() => go({ name: "menu", page: "plans" })}
            onSessionExpired={() => setSession(null)}
          />
        );
      case "privacy":
        return <PrivacyPage onBack={toHome} />;
      case "terms":
        return <TermsPage onBack={toHome} />;
      case "plans":
        return (
          <PlansPage
            onBack={() => {
              setPlanReason(null);
              toHome();
            }}
            reason={planReason ? limitText(planReason) : null}
            autoBuy={planAutoBuy}
            onPrivacy={() => go({ name: "menu", page: "privacy" })}
            onTerms={() => go({ name: "menu", page: "terms" })}
          />
        );
      case "newbusiness":
        return <NewBusinessPage onBack={toHome} onJoin={() => go({ name: "menu", page: "join" })} />;
      case "team":
        if (session && teamPerson) {
          return (
            <TeamMemberPage
              session={session}
              person={teamPerson}
              onBack={() => setTeamPerson(null)}
              onRemoved={() => setTeamPerson(null)}
            />
          );
        }
        return session ? (
          <TeamPage
            session={session}
            businessId={effMembership?.role === "owner" ? effMembership.businessId : null}
            isMember={!!memberBusinessId}
            onOpen={setTeamPerson}
            onPlans={() => {
              // "Paketlere geç" düğmesi: paketler sayfası doğrudan açılır (üstte "Ekip kurmak için Premium'a geçin" yazar).
              // Önceden sınır penceresi bu sayfada görünmüyor, kişi düğmeye tekrar tekrar basıyordu.
              trackEvent("paket_siniri", "goster:team");
              openPlans("team");
            }}
            onBack={toHome}
          />
        ) : null;
      case "join":
        return <JoinBusinessPage onBack={toHome} />;
      case "support":
        return (
          <SupportPage
            diagnostics={t("Hesabım • {p} kişi, {x} işlem, {n} not • {ua}", { p: parties.length, x: transactions.length, n: notes.length, ua: navigator.userAgent })}
            onBack={toHome}
          />
        );
    }
  }

  if (view.name === "party") {
    const party = parties.find((p) => p.id === view.id);
    if (party && isExpenseGroup(groups, party.kind)) {
      return (
        <ExpensePage
          item={party}
          accounts={accounts}
          transactions={transactions}
          onAdd={(list) => setTransactions((prev) => [...prev, ...list])}
          onUpdate={(list) => {
            const byId = new Map(list.map((tx) => [tx.id, tx]));
            setTransactions((prev) => prev.map((tx) => byId.get(tx.id) ?? tx));
          }}
          onDelete={(ids) => {
            const doomed = new Set(ids);
            setTransactions((prev) => prev.filter((tx) => !doomed.has(tx.id)));
          }}
          onEdit={() => go({ name: "edit", id: party.id, back: view })}
          onDeleteItem={() => {
            setParties((prev) => prev.filter((p) => p.id !== party.id));
            setTransactions((prev) => prev.filter((tx) => tx.customerId !== party.id));
            go(view.back?.name === "menu" ? view.back : { name: "home" });
          }}
          onBack={() => go(view.back ?? { name: "home" })}
        />
      );
    }
    if (party) {
      return (
        <CustomerPage
          customer={party}
          profile={profile}
          accounts={accounts}
          transactions={transactions}
          onAdd={(tx) => setTransactions((prev) => [...prev, tx])}
          onUpdate={(tx) =>
            setTransactions((prev) => prev.map((t) => (t.id === tx.id ? tx : t)))
          }
          onDelete={deleteTransaction}
          onOpenStock={(moveId) => {
            const move = stockMoves.find((m) => m.id === moveId);
            if (move) go({ name: "product", id: move.productId, back: view });
          }}
          onEdit={() => go({ name: "edit", id: party.id, back: view })}
          canDelete={party.id !== CASH_SALE_PARTY}
          onDeleteParty={() => {
            if (party.id === CASH_SALE_PARTY) return;
            unlinkParties(new Set([party.id]));
            setParties((prev) => prev.filter((p) => p.id !== party.id));
            setTransactions((prev) => prev.filter((t) => t.customerId !== party.id));
            go(view.back?.name === "menu" ? view.back : { name: "home" });
          }}
          onBack={() => go(view.back ?? { name: "home" })}
        />
      );
    }
  }

  return (
    <>
    {welcome === "plans" && (
      <div className="welcome-wrap">
        {/* Yasal bağlantılar Apple kuralı gereği çalışmalı: sayfa açılır, "Geri" ile bu karşılama ekranına dönülür */}
        <PlansPage
          onBack={() => setWelcome("off")}
          onPrivacy={() => go({ name: "menu", page: "privacy" })}
          onTerms={() => go({ name: "menu", page: "terms" })}
        />
        <div className="welcome-bar">
          <button type="button" className="welcome-free" onClick={() => setWelcome("off")}>{t("Ücretsiz olarak devam et")}</button>
        </div>
      </div>
    )}
    <PricePrefetch active={prefetchPrices} />
    {phonePrompt && session && (
      <PhonePrompt
        session={session}
        onDone={() => setPhonePrompt(false)}
        onLater={() => {
          markPhonePromptDismissed();
          setPhonePrompt(false);
        }}
      />
    )}
    {/* Numaraya gelen ekip daveti (Menü açıkken gösterilmez) */}
    {session && !drawerOpen && <InviteCard session={session} />}
    <Dashboard
      profile={profile}
      accounts={accounts}
      onOpenMenu={() => setDrawerOpen(true)}
      listSort={settings.listSort}
      onOpenKasa={() => go({ name: "kasa" })}
      onOpenPlans={() => go({ name: "menu", page: "newbusiness" })}
      onPlans={() => limitReached("businesses")}
      serverBusinesses={serverBusinesses}
      canCreateBusiness={canCreateBusiness}
      parties={parties}
      members={membersOf(currentTab)}
      activeTab={currentTab}
      tabs={tabs}
      transactions={transactions}
      expenseIds={expenseIds}
      expenseActive={expenseActive}
      highlightId={addedId}
      onSelectParty={(id) => go({ name: "party", id })}
      onArchive={(id) => setArchived(id, true)}
      onDeleteParty={(id) => {
        if (id === CASH_SALE_PARTY) return;
        unlinkParties(new Set([id]));
        setParties((prev) => prev.filter((p) => p.id !== id));
        setTransactions((prev) => prev.filter((t) => t.customerId !== id));
      }}
      stockActive={stockActive}
      tabProducts={stockActive ? productsOf(currentTab) : []}
      products={products}
      stockMoves={stockMoves}
      onSelectProduct={(id) => go({ name: "product", id })}
      onDeleteProduct={deleteProduct}
      onNewParty={() => {
        if (stockActive) {
          if (!canAddItem(productsOf(currentTab).length, limitPlan)) {
            limitReached();
            return;
          }
          go({ name: "newProduct", tabId: currentTab });
          return;
        }
        if (!canAddItem(allOf(currentTab).length, limitPlan)) {
          limitReached();
          return;
        }
        // Cari hesapta (gider hariç) uygulamada iki seçenek sorulur; ilk müşteri rehberi sürerken doğrudan form açılır
        if (!expenseActive && !guideRunning && contactPickerAvailable()) {
          setAddChoice(currentTab);
          return;
        }
        go({ name: "new", kind: currentTab });
      }}
      onSelectTab={openTab}
      onCreateTab={createTab}
      onRenameTab={renameTab}
      onDeleteTab={deleteTab}
      nextStep={
        showNextStep
          ? {
              onAdd: () => {
                if (contactPickerAvailable()) void addFromContacts("customer");
                else go({ name: "new", kind: "customer" });
              },
              onDismiss: () => {
                writeFlag(NEXT_STEP_KEY, "1");
                setNextStepHidden(true);
              },
            }
          : undefined
      }
      usage={
        showUsage
          ? {
              used: tabUsed,
              max: tabMax,
              subject: tabSubject,
              onOpen: () => {
                // Hak tamamen dolduysa paketler sayfasının üstünde nedeni de yazar ("10 müşteri hakkınızı doldurdunuz…")
                setLimitSubject(tabSubject);
                openPlans(tabUsed >= tabMax ? "items" : null);
              },
            }
          : undefined
      }
    />
    {drawerOpen && (
      <MenuDrawer
        unread={pendingCount}
        businesses={businessList(serverBusinesses)}
        canCreateBusiness={canCreateBusiness}
        onNavigate={(page) => {
          setDrawerOpen(false);
          // Menüden işletme eklenirken sınır dolmuşsa uyarı penceresi açılır (ana ekrandaki gibi ölçülür)
          if ((page as string) === "limit:businesses") {
            metaLimitReached();
            trackEvent("paket_siniri", "goster:businesses");
            setLimitNotice("businesses");
            return;
          }
          go({ name: "menu", page });
        }}
        onClose={() => setDrawerOpen(false)}
        onSignOut={session ? logout : undefined}
        isMember={!!memberBusinessId}
      />
    )}
    </>
  );
  })();

  // Paket sınırı penceresi her ekranın üstünde açılır: ana ekranın yanında Kişiler, Arşiv ve ürün sayfalarından da
  // (önceden yalnızca ana ekranda çiziliyordu; diğer sayfalarda sınır dolunca hiçbir şey görünmüyordu)
  const welcomeSheet = welcomeGate ? (
    <WelcomeSheet
      onSignup={() => {
        // Üye ol: boş işletmeyle hesapsız deneme ve ilk müşteri rehberi başlar; işletme adı üyelikten sonra sorulur
        emptyWorkspace("");
        writeFlag(TRIAL_KEY, "1");
        startGuide();
        setGuideOver(false);
        setTrial(true);
        setView({ name: "home" });
      }}
      onSignin={() => {
        try {
          sessionStorage.removeItem(JOIN_AFTER_LOGIN_KEY);
        } catch {
          /* yoksayılır */
        }
        setEntry("signin");
      }}
      onJoin={() => {
        try {
          sessionStorage.setItem(JOIN_AFTER_LOGIN_KEY, "1");
        } catch {
          /* bayrak yazılamasa da giriş ekranı açılır */
        }
        setEntry("join");
      }}
    />
  ) : null;
  const limitSheet = limitNotice ? (
    <LimitSheet
      key={limitNotice}
      kind={limitNotice}
      text={limitText(limitNotice)}
      offer={limitNotice !== "team" && !memberBusinessId && CURRENT_PLAN === "free" && purchasesAvailable()}
      onPlans={() => openPlans(limitNotice)}
      onBuy={(option) => openPlans(limitNotice, option)}
      onPrivacy={() => {
        setLimitNotice(null);
        go({ name: "menu", page: "privacy" });
      }}
      onTerms={() => {
        setLimitNotice(null);
        go({ name: "menu", page: "terms" });
      }}
      onClose={() => setLimitNotice(null)}
    />
  ) : null;

  const addSheets = (
    <>
      {addChoice && !limitNotice && (
        <AddPartyChoice
          title={addChoice === "customer" ? t("Yeni müşteri") : addChoice === "supplier" ? t("Yeni tedarikçi") : t("Yeni kayıt")}
          busy={picking}
          room={roomIn(addChoice)}
          onContacts={() => void addFromContacts(addChoice)}
          onManual={() => {
            const kind = addChoice;
            setAddChoice(null);
            go({ name: "new", kind });
          }}
          onClose={() => setAddChoice(null)}
        />
      )}
      {guideContacts && !contactsOutcome && !contactsTrim && (
        <GuideContacts busy={picking} room={roomIn("customer")} onContacts={() => void addFromContacts("customer", true)} onLater={finishGuideContacts} />
      )}
      {contactBook && (
        <ContactList
          title={t("Rehberden ekle")}
          book={contactBook}
          room={roomIn(contactBook.kind)}
          listed={listedIn(allOf(contactBook.kind))}
          busy={picking}
          limitText={
            memberBusinessId
              ? t("Bu işletmenin paket sınırına ulaşıldı. Daha fazlası için işletme yetkilisinin Premium'a geçmesi gerekir.")
              : itemsLimitText(subjectOf(contactBook.kind), String(LIMITS[limitPlan ?? CURRENT_PLAN].itemsPerTab))
          }
          onAdd={(chosen) => takeContacts(chosen, contactBook.kind, contactBook.inGuide)}
          onLimit={() => {
            if (!memberBusinessId) metaLimitReached();
            trackEvent("rehberden", "sinir");
          }}
          onPlans={
            memberBusinessId || (cloudEnabled && !session)
              ? undefined
              : (chosen, blocked) => {
                  // İşaretli kişiler şimdi eklenir; sınıra takılan kişi Premium alınınca eklenir
                  const { kind } = contactBook;
                  const { fresh } = contactsToParties([...chosen, blocked], kind, allOf(kind));
                  const now = fresh.slice(0, roomIn(kind));
                  setContactBook(null);
                  setAddChoice(null);
                  if (now.length) {
                    setParties((prev) => [...prev, ...now]);
                    trackEvent("rehberden", `eklenen:${now.length}`);
                  }
                  setActiveTab(kind);
                  setWaitingContacts(fresh.slice(now.length));
                  if (guideContacts) finishGuideContacts();
                  setLimitSubject(subjectOf(kind));
                  openPlans("items");
                }
          }
          onSystemPicker={() => void addFromContacts(contactBook.kind, contactBook.inGuide, true)}
          onClose={() => setContactBook(null)}
        />
      )}
      {contactsTrim && (
        <ContactsTrim
          people={contactsTrim.people}
          room={roomIn(contactsTrim.kind)}
          onAdd={(chosen) => {
            setContactsTrim(null);
            saveContacts(contactsTrim.kind, chosen, contactsTrim.duplicates, contactsTrim.inGuide);
          }}
          onPlans={
            memberBusinessId || (cloudEnabled && !session)
              ? undefined
              : (chosen) => {
                  // İşaretli kişiler şimdi eklenir, kalanlar Premium alınınca eklenir
                  setParties((prev) => [...prev, ...chosen]);
                  setActiveTab(contactsTrim.kind);
                  setWaitingContacts(contactsTrim.people.filter((p) => !chosen.includes(p)));
                  setContactsTrim(null);
                  if (guideContacts) finishGuideContacts();
                  setLimitSubject(subjectOf(contactsTrim.kind));
                  openPlans("items");
                }
          }
          onClose={() => setContactsTrim(null)}
        />
      )}
      {contactsOutcome && (
        <ContactsResult
          outcome={contactsOutcome}
          onClose={() => {
            setContactsOutcome(null);
            if (guideContacts) finishGuideContacts();
          }}
        />
      )}
    </>
  );

  if (!desktop)
    return (
      <>
        {screen}
        {limitSheet}
        {addSheets}
        {welcomeSheet}
      </>
    );
  // Geniş ekran: menü telefondaki gibi soldan açılır (sabit değil); ekranlar geniş düzende
  return (
    <div className="desk-shell">
      <main className="desk-main">{screen}</main>
      {limitSheet}
      {addSheets}
      {welcomeSheet}
    </div>
  );
}
