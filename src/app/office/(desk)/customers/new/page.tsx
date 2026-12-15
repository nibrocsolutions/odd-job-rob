export default function NewCustomerPage() {
  return (
    <>
      <p className="eyebrow">Customers</p>
      <h1>Add a customer</h1>
      <form className="form-card" method="post" action="/api/office/customers">
        <label className="field">
          <span>Name</span>
          <input name="name" required maxLength={120} />
        </label>
        <div className="split">
          <label className="field">
            <span>Phone</span>
            <input name="phone" maxLength={40} />
          </label>
          <label className="field">
            <span>Email</span>
            <input name="email" maxLength={254} />
          </label>
        </div>
        <label className="field">
          <span>Street</span>
          <input name="address_line" maxLength={160} />
        </label>
        <div className="split">
          <label className="field">
            <span>City</span>
            <input name="city" maxLength={80} />
          </label>
          <label className="field">
            <span>State</span>
            <input name="region" maxLength={40} />
          </label>
        </div>
        <label className="field">
          <span>Postal code</span>
          <input name="postal_code" maxLength={20} />
        </label>
        <label className="field">
          <span>Notes</span>
          <textarea name="notes" maxLength={2000} />
        </label>
        <button className="button" type="submit">
          Save customer
        </button>
      </form>
    </>
  );
}
