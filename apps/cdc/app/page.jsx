export default function Home() {
  const stats = [
    ["Registered CDAs", "48", "Communities under administration"],
    ["Active Executives", "126", "CDC leadership members"],
    ["Outstanding Levies", "₦2,450,000", "Across affiliated CDAs"],
    ["Upcoming Meetings", "3", "Scheduled engagements"],
  ];

  const menu = [
    "Dashboard",
    "CDA Management",
    "Executive Management",
    "Dues & Levies",
    "Meetings",
    "Announcements",
    "Projects",
    "Documents",
    "Reports",
    "Excos Platform",
    "Settings",
  ];

  return (
    <main className="dashboard">
      <aside className="sidebar">
        <div className="brand">
          <div className="brandmark">R</div>
          <div>
            <strong>RegalCommunity</strong>
            <small>Hub CDC</small>
          </div>
        </div>

        <p className="nav-label">ADMINISTRATION</p>
        {menu.map((item, index) => (
          <div className={`nav-item ${index === 0 ? "active" : ""}`} key={item}>
            <span>{["⌂","▦","♙","₦","▣","◉","◆","▤","▥","◌","⚙"][index]}</span>
            {item}
          </div>
        ))}

        <div className="sidebar-footer">
          <div className="avatar">A</div>
          <div><strong>CDC Administrator</strong><small>Executive Account</small></div>
        </div>
      </aside>

      <section className="main">
        <header className="topbar">
          <div>
            <small>REGALCOMMUNITY HUB / CDC</small>
            <h1>CDC Dashboard</h1>
          </div>
          <button className="profile">CDC Admin ▾</button>
        </header>

        <div className="welcome">
          <h2>Welcome to RegalCommunity Hub</h2>
          <p>Manage CDAs, leadership, community affairs and CDC administration from one place.</p>
        </div>

        <div className="stats">
          {stats.map(([title, value, note]) => (
            <article className="stat-card" key={title}>
              <span>{title}</span>
              <strong>{value}</strong>
              <small>{note}</small>
            </article>
          ))}
        </div>

        <div className="content-grid">
          <article className="panel">
            <h3>Administration Overview</h3>
            <p>Central administration for affiliated Community Development Associations.</p>
            <div className="quick-actions">
              <button>+ Register CDA</button>
              <button>+ Create Meeting</button>
              <button>+ Send Circular</button>
              <button>View Reports</button>
            </div>
          </article>

          <article className="panel">
            <h3>Recent Activity</h3>
            <div className="activity">
              <strong>CDC Administration</strong>
              <small>Activity records will appear here.</small>
            </div>
            <div className="activity">
              <strong>Meetings & Resolutions</strong>
              <small>Track meetings, attendance and resolutions.</small>
            </div>
            <div className="activity">
              <strong>Financial Monitoring</strong>
              <small>Monitor CDA obligations and levy records.</small>
            </div>
          </article>
        </div>

        <footer>RegalCommunity Hub CDC · Powered by Regal Premium Company Limited</footer>
      </section>
    </main>
  );
}
