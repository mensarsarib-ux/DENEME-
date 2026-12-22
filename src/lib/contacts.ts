import { Capacitor } from "@capacitor/core";
import { Contacts } from "@capacitor-community/contacts";

/** Rehberden seçilen kişi: görünen ad, telefon ve e-posta (yoksa boş) */
export interface PickedContact {
  name: string;
  phone: string;
  email: string;
}

/** Rehberden seçme yalnızca yerel uygulamada çalışır; tarayıcıda düğme gösterilmez */
export const contactPickerAvailable = () => Capacitor.isNativePlatform();

/** Bir seferde birden çok kişi seçilebiliyor mu (iPhone'un seçicisi; Android'in seçicisi tek kişi verir) */
export const multiContactPicker = () => Capacitor.getPlatform() === "ios";

type RawContact = {
  name?: { given?: string | null; family?: string | null };
  organization?: { company?: string | null };
  phones?: { number?: string | null }[];
  emails?: { address?: string | null }[];
};

function toPicked(contact: RawContact): PickedContact {
  const person = [contact.name?.given, contact.name?.family].filter(Boolean).join(" ").trim();
  const company = contact.organization?.company?.trim() ?? "";
  return {
    // Şirket adı varsa kayıt adı olarak o kullanılır (müşteri ve tedarikçiler çoğunlukla firmadır)
    name: company || person,
    phone: contact.phones?.[0]?.number?.trim() ?? "",
    email: contact.emails?.[0]?.address?.trim() ?? "",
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
