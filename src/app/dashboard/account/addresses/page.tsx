import { MapPin, Plus } from "lucide-react";
import { connection } from "next/server";
import { Suspense } from "react";
import { getCustomerAccount } from "@/lib/customer-account";
import { deleteAddress, saveAddress, setDefaultAddress } from "./actions";
import "./addresses.css";

type CustomerAddress = {
  id: string;
  label: string;
  full_name: string;
  phone: string;
  address_line_1: string;
  address_line_2: string | null;
  city: string;
  state: string;
  country: string;
  is_default: boolean;
};

export default function AddressesPage() {
  return (
    <Suspense fallback={<main className="account-main"><p role="status">Loading saved addresses…</p></main>}>
      <SavedAddressesPage />
    </Suspense>
  );
}

async function SavedAddressesPage() {
  await connection();
  const { supabase, user } = await getCustomerAccount();
  const { data, error } = await supabase
    .from("customer_addresses")
    .select("id,label,full_name,phone,address_line_1,address_line_2,city,state,country,is_default")
    .eq("user_id", user.id)
    .order("is_default", { ascending: false })
    .order("created_at", { ascending: false });

  if (error) throw error;
  const addresses = (data ?? []) as CustomerAddress[];

  return (
    <div className="addresses-page">
      <header className="account-page-heading">
        <div>
          <span className="account-page-eyebrow">DELIVERY PREFERENCES</span>
          <h1>Address Book</h1>
          <p>Manage the places where you receive your orders.</p>
        </div>
      </header>
      <section className="account-panel">
        {addresses.length === 0 ? (
          <div className="account-empty-state">
            <span className="overview-empty-icon"><MapPin aria-hidden="true" size={24} /></span>
            <h3>No saved addresses</h3>
            <p>Add an address to make checkout faster.</p>
          </div>
        ) : (
          <div className="saved-address-list">
            {addresses.map((address) => (
              <article className="saved-address-card" key={address.id}>
                <div className="saved-address-card-heading">
                  <h3>{address.label}</h3>
                  {address.is_default ? <span className="default-address-badge">Default</span> : null}
                </div>
                <p><strong>{address.full_name}</strong></p>
                <p>{address.phone}</p>
                <p>{address.address_line_1}{address.address_line_2 ? `, ${address.address_line_2}` : ""}</p>
                <p>{address.city}, {address.state}, {address.country}</p>
                <div className="saved-address-actions">
                  {!address.is_default ? (
                    <form action={setDefaultAddress}>
                      <input type="hidden" name="address_id" value={address.id} />
                      <button className="text-action" type="submit">Set as default</button>
                    </form>
                  ) : null}
                  <details className="address-edit-panel">
                    <summary>Edit</summary>
                    <form action={saveAddress} className="address-form">
                      <input type="hidden" name="address_id" value={address.id} />
                      <label>Label<input name="label" maxLength={40} defaultValue={address.label} required /></label>
                      <label>Recipient name<input name="full_name" autoComplete="name" maxLength={120} defaultValue={address.full_name} required /></label>
                      <label>Phone<input name="phone" autoComplete="tel-national" inputMode="numeric" pattern="[0-9]{11}" maxLength={11} defaultValue={address.phone} required /></label>
                      <label>Address line 1<input name="address_line_1" autoComplete="address-line1" maxLength={160} defaultValue={address.address_line_1} required /></label>
                      <label>Address line 2 (optional)<input name="address_line_2" autoComplete="address-line2" maxLength={160} defaultValue={address.address_line_2 ?? ""} /></label>
                      <label>City<input name="city" autoComplete="address-level2" maxLength={100} defaultValue={address.city} required /></label>
                      <label>State<input name="state" autoComplete="address-level1" maxLength={100} defaultValue={address.state} required /></label>
                      <label className="address-default-check"><input name="is_default" type="checkbox" defaultChecked={address.is_default} /> Set as default address</label>
                      <button className="address-save-button" type="submit">Save changes</button>
                    </form>
                  </details>
                  <form action={deleteAddress}>
                    <input type="hidden" name="address_id" value={address.id} />
                    <button className="text-action danger" type="submit">Delete</button>
                  </form>
                </div>
              </article>
            ))}
          </div>
        )}
        <details className="address-form-panel">
          <summary><Plus aria-hidden="true" size={18} /> Add a new address</summary>
          <form action={saveAddress} className="address-form">
            <label>Label<input name="label" maxLength={40} placeholder="Home or Office" required /></label>
            <label>Recipient name<input name="full_name" autoComplete="name" maxLength={120} required /></label>
            <label>Phone<input name="phone" autoComplete="tel-national" inputMode="numeric" pattern="[0-9]{11}" maxLength={11} required /></label>
            <label>Address line 1<input name="address_line_1" autoComplete="address-line1" maxLength={160} required /></label>
            <label>Address line 2 (optional)<input name="address_line_2" autoComplete="address-line2" maxLength={160} /></label>
            <label>City<input name="city" autoComplete="address-level2" maxLength={100} required /></label>
            <label>State<input name="state" autoComplete="address-level1" maxLength={100} required /></label>
            <label className="address-default-check"><input name="is_default" type="checkbox" /> Set as default address</label>
            <button className="address-save-button" type="submit">Save address</button>
          </form>
        </details>
      </section>
    </div>
  );
}
