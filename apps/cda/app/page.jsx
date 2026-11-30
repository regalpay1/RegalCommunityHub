export default function Home() {
const menu = [
"Dashboard",
"Residents",
"Executives",
"Finances",
"Meetings",
"Projects",
"Announcements",
"Documents",
"Reports",
"Settings",
];

return (
<main style={{
minHeight: "100vh",
background: "#f1f5f9",
fontFamily: "Arial, sans-serif",
color: "#1e293b"
}}>
<header style={{
background: "#0f172a",
color: "white",
padding: "20px"
}}>
<h1 style={{margin: 0}}>RegalCommunity Hub</h1>
<p style={{marginBottom: 0}}>
CDA Administration Portal
</p>
</header>

<div style={{
display: "flex",
flexWrap: "wrap",
gap: "20px",
padding: "20px"
}}>
<aside style={{
background: "white",
padding: "20px",
borderRadius: "12px",
minWidth: "200px",
flex: "1"
}}>
<h3>Navigation</h3>
{menu.map((item) => (
<div key={item} style={{
padding: "12px",
marginBottom: "5px",
background: item === "Dashboard" ? "#dbeafe" : "white",
borderRadius: "8px",
cursor: "pointer"
}}>
{item}
</div>
))}
</aside>

<section style={{flex: "3", minWidth: "280px"}}>
<h2>Dashboard Overview</h2>
<p>Welcome to your CDA management platform.</p>

<div style={{
display: "grid",
gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
gap: "15px"
}}>
{[
["Total Residents", "0"],
["Registered Houses", "0"],
["Outstanding Dues", "₦0"],
["Active Projects", "0"]
].map(([title, value]) => (
<div key={title} style={{
background: "white",
padding: "22px",
borderRadius: "12px",
boxShadow: "0 2px 8px rgba(0,0,0,0.05)"
}}>
<p style={{color: "#64748b"}}>{title}</p>
<h2 style={{margin: 0}}>{value}</h2>
iys                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 </div>
))}
</div>

<div style={{
background: "white",
marginTop: "20px",
padding: "20px",
borderRadius: "12px"
}}>
<h3>CDA Administration</h3>
<p>
Manage residents, executives, dues, meetings,
projects, community announcements and records.
</p>
</div>

<div style={{
background: "white",
marginTop: "20px",
padding: "20px",
borderRadius: "12px"

}}>
<h3>Quick Actions</h3>
<p>Register a Resident</p>
<p>Record a Payment</p>
<p>Schedule a Meeting</p>
<p>Create an Announcement</p>
<p>Track a Community Project</p>
</div>

<div style={{
background: "white",
marginTop: "20px",
padding: "20px",
borderRadius: "12px"
}}>
<h3>Recent Activities</h3>
<p>No activities recorded yet.</p>
</div>
</section>
</div>
</main>
);
}
