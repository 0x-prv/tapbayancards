// The skeleton stands in for the real profile, so it uses the same page and
// panel classes. Appearance is stored per profile and is not known until the
// page loads, so the light scope is the neutral default.
export default function CardLoading() {
  return (
    <main className="public-profile-page public-profile-page--light min-h-dvh" data-appearance="light" aria-busy="true">
      <div className="public-profile-content">
        <section className="public-profile-panel" aria-label="Loading profile">
          <p className="muted-text">Loading profile…</p>
        </section>
      </div>
    </main>
  );
}
