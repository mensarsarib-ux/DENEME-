// @capacitor-community/contacts eklentisinin "rehberden seç" metodunu iOS'ta değiştirir:
// - Rehber izni istemeden Apple'ın kişi seçicisi açılır (seçici, yalnızca seçilen kişiyi uygulamaya verir).
//   İzin verilmişse uygulama kendi aramalı listesini kullanır (getContacts); bu seçici izinsiz yol olarak kalır.
// - Kullanıcı yalnızca bazı kişileri paylaştıysa (iOS 18 "limited") rehber okunabilir ve durum "limited" olarak bildirilir.
// - Seçilen kişiden yalnızca ad, şirket, telefonlar ve e-postalar okunur (okunmayan alana erişip çökmesin).
// - Vazgeçilirse istek "cancelled" hatasıyla biter (aksi hâlde uygulama yanıt beklerken takılı kalır).
// - "multiple" verilirse seçici çoklu seçimle açılır ve işaretlenen tüm kişiler "contacts" listesinde döner (izin yine istenmez).
// npm install sonrasında çalışır; zaten değiştirildiyse dokunmaz.
const fs = require("fs");
const path = require("path");

// Android: sistemin telefon numarası seçicisi açılır. Seçici, yalnızca seçilen numaranın satırını okuma hakkı verir;
// rehber izni (READ_CONTACTS) gerekmez. Vazgeçilirse istek "cancelled" ile biter. Android'in seçicisi tek kişi verir.
const javaPath = path.join(__dirname, "..", "node_modules", "@capacitor-community", "contacts", "android", "src", "main", "java", "getcapacitor", "community", "contacts", "ContactsPlugin.java");
if (fs.existsSync(javaPath)) {
  let java = fs.readFileSync(javaPath, "utf8");
  if (!java.includes("HESABIM_PICKER")) {
    const from = java.indexOf("    @PluginMethod\n    public void pickContact(PluginCall call) {");
    const to = java.indexOf("    private void rejectCall(");
    if (from < 0 || to < from) throw new Error("contacts: Android pickContact bulunamadı");
    java =
      java.slice(0, from) +
      `    // HESABIM_PICKER: izin istemeyen kişi seçici
    @PluginMethod
    public void pickContact(PluginCall call) {
        try {
            Intent intent = new Intent(Intent.ACTION_PICK, ContactsContract.CommonDataKinds.Phone.CONTENT_URI);
            startActivityForResult(call, intent, "pickContactResult");
        } catch (Exception exception) {
            rejectCall(call, exception);
        }
    }

    @ActivityCallback
    private void pickContactResult(PluginCall call, ActivityResult activityResult) {
        if (call == null) return;
        Uri uri = activityResult.getData() == null ? null : activityResult.getData().getData();
        if (activityResult.getResultCode() != Activity.RESULT_OK || uri == null) {
            call.reject("cancelled");
            return;
        }
        String[] columns = new String[] {
            ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME,
            ContactsContract.CommonDataKinds.Phone.NUMBER
        };
        try (android.database.Cursor cursor = getContext().getContentResolver().query(uri, columns, null, null, null)) {
            if (cursor == null || !cursor.moveToFirst()) {
                call.reject("Contact not found.");
                return;
            }
            String displayName = cursor.getString(0);
            String number = cursor.getString(1);
            JSObject name = new JSObject();
            name.put("given", displayName == null ? "" : displayName);
            JSObject phone = new JSObject();
            phone.put("number", number == null ? "" : number);
            com.getcapacitor.JSArray phones = new com.getcapacitor.JSArray();
            phones.put(phone);
            JSObject contact = new JSObject();
            contact.put("name", name);
            contact.put("phones", phones);
            JSObject result = new JSObject();
            result.put("contact", contact);
            call.resolve(result);
        } catch (Exception exception) {
            rejectCall(call, exception);
        }
    }

` +
      java.slice(to);
    fs.writeFileSync(javaPath, java);
  }
}

const swiftPath = path.join(__dirname, "..", "node_modules", "@capacitor-community", "contacts", "ios", "Plugin", "ContactsPlugin.swift");
if (!fs.existsSync(swiftPath)) process.exit(0);

let swift = fs.readFileSync(swiftPath, "utf8");
if (swift.includes("HESABIM_PICKER_3")) process.exit(0);
if (swift.includes("HESABIM_PICKER")) throw new Error("contacts: eski yama bulundu; node_modules/@capacitor-community/contacts silinip yeniden kurulmalı");

// iOS 18 "limited" izni (değeri 4): eklentinin bu sürümü tanımıyor, reddedilmiş sayıyordu
const LIMITED = "CNContactStore.authorizationStatus(for: .contacts).rawValue == 4";
for (const [from, to] of [
  [
    `            permissionState = "granted"
        @unknown default:
            permissionState = "prompt"`,
    `            permissionState = "granted"
        default:
            permissionState = ${LIMITED} ? "limited" : "prompt"`,
  ],
  [
    `            return true
        @unknown default:
            return false`,
    `            return true
        default:
            return ${LIMITED}`,
  ],
]) {
  if (swift.split(from).length !== 2) throw new Error("contacts: izin durumu bölümü bulunamadı");
  swift = swift.replace(from, to);
}

const start = swift.indexOf("    @objc func pickContact(_ call: CAPPluginCall) {");
if (start < 0) throw new Error("contacts: pickContact bulunamadı");

const replacement = `    // HESABIM_PICKER_3: izin istemeyen kişi seçici (tek ya da çoklu)
    @objc func pickContact(_ call: CAPPluginCall) {
        let multiple = call.getBool("multiple") ?? false
        DispatchQueue.main.async {
            self.bridge?.saveCall(call)
            self.pickContactCallbackId = call.callbackId
            let contactPicker = CNContactPickerViewController()
            if multiple {
                // Seçici, yalnızca çoklu seçim metodunu bilen bir temsilciyle açılınca onay kutuları gösterir
                let delegate = HesabimMultiContactPicker { [weak self] contacts in
                    guard let self = self, let saved = self.bridge?.savedCall(withID: self.pickContactCallbackId ?? "") else { return }
                    if let contacts = contacts, !contacts.isEmpty {
                        saved.resolve(["contacts": contacts.map { hesabimContactPayload($0) }])
                    } else {
                        saved.reject("cancelled")
                    }
                    self.bridge?.releaseCall(saved)
                }
                hesabimPickerDelegate = delegate
                contactPicker.delegate = delegate
            } else {
                contactPicker.delegate = self
            }
            self.bridge?.viewController?.present(contactPicker, animated: true)
        }
    }

    public func contactPicker(_ picker: CNContactPickerViewController, didSelect selectedContact: CNContact) {
        guard let call = self.bridge?.savedCall(withID: self.pickContactCallbackId ?? "") else { return }
        call.resolve(["contact": hesabimContactPayload(selectedContact)])
        self.bridge?.releaseCall(call)
    }

    public func contactPickerDidCancel(_ picker: CNContactPickerViewController) {
        guard let call = self.bridge?.savedCall(withID: self.pickContactCallbackId ?? "") else { return }
        call.reject("cancelled")
        self.bridge?.releaseCall(call)
    }
}

/// Seçici temsilciyi zayıf tutar; pencere açıkken silinmesin diye burada saklanır
private var hesabimPickerDelegate: HesabimMultiContactPicker?

private class HesabimMultiContactPicker: NSObject, CNContactPickerDelegate {
    private let done: ([CNContact]?) -> Void

    init(done: @escaping ([CNContact]?) -> Void) {
        self.done = done
    }

    func contactPicker(_ picker: CNContactPickerViewController, didSelect contacts: [CNContact]) {
        done(contacts)
        hesabimPickerDelegate = nil
    }

    func contactPickerDidCancel(_ picker: CNContactPickerViewController) {
        done(nil)
        hesabimPickerDelegate = nil
    }
}

/// Seçilen kişiden yalnızca ad, şirket, telefonlar ve e-postalar okunur
private func hesabimContactPayload(_ contact: CNContact) -> [String: Any] {
    var given = ""
    var family = ""
    var organization = ""
    var phones: [String] = []
    var emails: [String] = []
    if contact.isKeyAvailable(CNContactGivenNameKey) { given = contact.givenName }
    if contact.isKeyAvailable(CNContactFamilyNameKey) { family = contact.familyName }
    if contact.isKeyAvailable(CNContactOrganizationNameKey) { organization = contact.organizationName }
    if contact.isKeyAvailable(CNContactPhoneNumbersKey) {
        phones = contact.phoneNumbers.map { $0.value.stringValue }
    }
    if contact.isKeyAvailable(CNContactEmailAddressesKey) {
        emails = contact.emailAddresses.map { String($0.value) }
    }
    return [
        "name": ["given": given, "family": family],
        "organization": ["company": organization],
        "phones": phones.map { ["number": $0] },
        "emails": emails.map { ["address": $0] }
    ]
}
`;

// Metot, dosyanın son metodudur; sınıfın kapanışı yeni metnin içindedir (yardımcılar sınıfın dışında durur)
swift = swift.slice(0, start) + replacement;
fs.writeFileSync(swiftPath, swift);
