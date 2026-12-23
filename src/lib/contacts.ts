import { Capacitor } from "@capacitor/core";
import { Contacts } from "@capacitor-community/contacts";
import { locale } from "./i18n";

/** Rehberden seçilen kişi: görünen ad, telefon ve e-posta (yoksa boş) */
export interface PickedContact {
  name: string;
  phone: string;
  email: string;
  /** Kayıt adı şirket adıysa kişinin kendi adı (yalnızca rehber listesinde gösterilir ve aranır) */
  person?: string;
}

/** iPhone'un rehberi. "limited": kullanıcı yalnızca bazı kişileri paylaştı (iOS 18+); liste yalnızca onları içerir */
export interface ContactBook {
  access: "granted" | "limited";
  people: PickedContact[];
  /** Kullanıcı kişileri az önce iPhone'un izin penceresinde tek tek seçti: liste işaretli açılır, ikinci kez seçtirilmez */
  justShared: boolean;
}

/** Rehberden seçme yalnızca yerel uygulamada çalışır; tarayıcıda düğme gösterilmez */
export const contactPickerAvailable = () => Capacitor.isNativePlatform();

/** Bir seferde birden çok kişi seçilebiliyor mu (iPhone; Android'in seçicisi tek kişi verir) */
export const multiContactPicker = () => Capacitor.getPlatform() === "ios";

type RawContact = {
  name?: { given?: string | null; middle?: string | null; family?: string | null };
  organization?: { company?: string | null };
  phones?: { type?: string | null; number?: string | null }[];
  emails?: { address?: string | null }[];
};

/** Birden çok numarası olan kişide cep telefonu seçilir (WhatsApp hatırlatması cep numarasına gider); yoksa ilk numara */
function mainPhone(phones: RawContact["phones"]): string {
  const list = (phones ?? []).filter((p) => p.number?.trim());
  const mobile =
    list.find((p) => p.type === "mobile" || p.type === "iphone") ??
    list.find((p) => /^(00|\+)?(90)?0?5\d{9}$/.test((p.number ?? "").replace(/[^\d+]/g, "")));
  return (mobile ?? list[0])?.number?.trim() ?? "";
}

function toPicked(contact: RawContact): PickedContact {
  const person = [contact.name?.given, contact.name?.middle, contact.name?.family].filter(Boolean).join(" ").trim();
  const company = contact.organization?.company?.trim() ?? "";
  return {
    // Şirket adı varsa kayıt adı olarak o kullanılır (müşteri ve tedarikçiler çoğunlukla firmadır)
    name: company || person,
    phone: mainPhone(contact.phones),
    email: contact.emails?.[0]?.address?.trim() ?? "",
    ...(company && person && company !== person ? { person } : {}),
  };
}

const PROJECTION = { name: true, organization: true, phones: true, emails: true };

/**
 * Apple'ın kişi seçicisini açar. Rehber izni istenmez: seçici yalnızca seçilen kişiyi uygulamaya verir
 * (scripts/patch-contacts.cjs). Vazgeçilirse null döner.
 */
export async function pickContact(): Promise<PickedContact | null> {
  try {
    const { contact } = await Contacts.pickContact({ projection: PROJECTION });
    return toPicked(contact);
  } catch {
    return null;
  }
}

/** Kişi seçiciyi çoklu seçimle açar; yalnızca işaretlenen kişiler gelir. Vazgeçilirse null döner. */
export async function pickContacts(): Promise<PickedContact[] | null> {
  if (!multiContactPicker()) {
    const one = await pickContact();
    return one ? [one] : null;
  }
  try {
    const result = (await Contacts.pickContact({ projection: PROJECTION, multiple: true } as Parameters<
      typeof Contacts.pickContact
    >[0])) as unknown as { contacts?: RawContact[]; contact?: RawContact };
    const list = result.contacts ?? (result.contact ? [result.contact] : []);
    return list.length ? list.map(toPicked) : null;
  } catch {
    return null;
  }
}

/**
 * iPhone'da rehberi okur: arayarak ve sınırı aşmadan toplu seçim yapılabilsin diye. İlk çağrıda Apple'ın izin
 * penceresi çıkar. İzin verilmediyse, rehber boşsa ya da okunamadıysa null döner; çağıran taraf izin istemeyen
 * seçiciyi (pickContacts) açar. Rehber telefondan çıkmaz: yalnızca işaretlenen kişiler kayda dönüşür.
 */
export async function readContacts(): Promise<ContactBook | null> {
  if (!multiContactPicker()) return null;
  try {
    const before = (await Contacts.checkPermissions()).contacts as string;
    const access = (await Contacts.requestPermissions()).contacts as string;
    if (access !== "granted" && access !== "limited") return null;
    const { contacts } = await Contacts.getContacts({ projection: PROJECTION });
    const people = sortPeople((contacts as RawContact[]).map(toPicked).filter((p) => p.name || p.phone));
    return people.length ? { access, people, justShared: access === "limited" && before === "prompt" } : null;
  } catch {
    return null;
  }
}

/** Ada göre sıralar; harfle başlamayan adlar (numara, simge) sona kalır */
export function sortPeople(people: PickedContact[]): PickedContact[] {
  const order = new Intl.Collator(locale(), { sensitivity: "base", numeric: true });
  const letter = (p: PickedContact) => (/^\p{L}/u.test(p.name) ? 0 : 1);
  return [...people].sort((a, b) => letter(a) - letter(b) || order.compare(a.name || a.phone, b.name || b.phone));
}

/** Rehber izni daha önce reddedildi mi? (izin penceresi açmaz) */
export async function contactsDenied(): Promise<boolean> {
  if (!multiContactPicker()) return false;
  try {
    return ((await Contacts.checkPermissions()).contacts as string) === "denied";
  } catch {
    return false;
  }
}

/** iPhone Ayarları'nda uygulamanın sayfasını açar (Kişiler izni oradan değişir) */
export function openAppSettings(): void {
  window.location.href = "app-settings:";
}
