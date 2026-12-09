import { useMemo, useState } from "react";
import { useNavigate, useOutletContext } from "react-router-dom";

function getDocSummary(doc) {
  const ext = doc?.final_extraction || doc?.ocr_result?.extraction || {};
  let vendorName = ext.vendor_details?.name || "";
  let invoiceNo = ext.invoice_details?.invoice_number || "";
  if (!vendorName || vendorName === "Unknown Vendor" || vendorName === "N/A") {
    if (doc?.filename) {
      const parts = doc.filename.split(" - ");
      vendorName = parts.length >= 2 ? parts[0].trim() : doc.filename.trim();
      if (!invoiceNo && parts.length >= 2) invoiceNo = parts.slice(1).join(" - ").trim();
    }
  }
  const grandTotal = parseFloat(doc?.grand_total) || parseFloat(ext.tax_summary?.grand_total) || 0;
  return {
    vendorName: vendorName || "Unknown Vendor",
    invoiceNo: invoiceNo || "—",
    grandTotal,
  };
}

function formatINR(amount) {
  const num = Number(amount || 0);
  if (num >= 10000000) return `₹${(num / 10000000).toFixed(2)}Cr`;
  if (num >= 100000) return `₹${(num / 100000).toFixed(2)}L`;
  return `₹${num.toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;
}

function formatRelativeTime(dateStr) {
  if (!dateStr) return "Just now";
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return "Just now";
  const diffMins = Math.floor((Date.now() - d.getTime()) / 60000);
  const timeStr = d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true });
  if (diffMins < 2) return `Just now (${timeStr})`;
  if (diffMins < 60) return `${diffMins} mins ago`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24 && d.toDateString() === new Date().toDateString()) return `${diffHours} hrs ago`;
  return `${d.toLocaleDateString("en-IN", { day: "2-digit", month: "short" })} • ${timeStr}`;
}

const STATUS_META = {
  PENDING_VALIDATION: { label: "Pending Validation", color: "#D97706", bg: "rgba(217, 119, 6, 0.12)" },
  PROCESSING: { label: "Processing", color: "#0284C7", bg: "rgba(2, 132, 199, 0.12)" },
  UPLOADING: { label: "Uploading", color: "#0284C7", bg: "rgba(2, 132, 199, 0.12)" },
  ARCHIVED: { label: "Archived", color: "#16A34A", bg: "rgba(22, 163, 74, 0.12)" },
  FAILED: { label: "Failed", color: "#DC2626", bg: "rgba(220, 38, 38, 0.12)" },
};

export default function DashboardPage() {
  const navigate = useNavigate();
  const outlet = useOutletContext() || {};
  const documents = outlet.documents || [];
  const stats = outlet.stats || {
    total: documents.length,
    pending: 0,
    processing: 0,
    failed: 0,
    archived: 0,
  };

  const [activeTab, setActiveTab] = useState("ALL");

  const { totalValue, topVendors } = useMemo(() => {
    let sum = 0;
    const vendorMap = new Map();

    for (const doc of documents) {
      const { vendorName, grandTotal } = getDocSummary(doc);
      if (grandTotal > 0) {
        sum += grandTotal;
        const prev = vendorMap.get(vendorName) || { name: vendorName, total: 0, count: 0 };
        prev.total += grandTotal;
        prev.count += 1;
        vendorMap.set(vendorName, prev);
      }
    }

    const sortedVendors = [...vendorMap.values()]
      .sort((a, b) => b.total - a.total)
      .slice(0, 5);

    return { totalValue: sum, topVendors: sortedVendors };
  }, [documents]);

  const filteredDocs = useMemo(() => {
    return documents
      .filter((doc) => {
        if (activeTab === "ALL") return true;
        if (activeTab === "PENDING") return doc.status === "PENDING_VALIDATION";
        if (activeTab === "PROCESSING") return doc.status === "PROCESSING" || doc.status === "UPLOADING";
        if (activeTab === "ARCHIVED") return doc.status === "ARCHIVED";
        if (activeTab === "FAILED") return doc.status === "FAILED";
        return true;
      })
      .slice(0, 8);
  }, [documents, activeTab]);

  const statCards = [
    {
      key: "total",
      label: "Total Invoices",
      value: stats.total,
      subtitle: "All uploaded documents",
      accent: "#2563EB",
      iconBg: "rgba(37, 99, 235, 0.12)",
      iconBorder: "rgba(37, 99, 235, 0.24)",
      onClick: () => navigate("/invoice/archive"),
      icon: (
        <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <polyline points="14 2 14 8 20 8" />
        </svg>
      ),
    },
    {
      key: "pending",
      label: "Pending Validation",
      value: stats.pending,
      subtitle: stats.pending > 0 ? "Awaiting review" : "All caught up",
      accent: "#D97706",
      iconBg: "rgba(217, 119, 6, 0.12)",
      iconBorder: "rgba(217, 119, 6, 0.24)",
      onClick: () => navigate("/invoice/validation"),
      icon: (
        <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
          <path d="M9 11l3 3L22 4" />
          <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
        </svg>
      ),
    },
    {
      key: "processing",
      label: "Processing Queue",
      value: stats.processing,
      subtitle: stats.processing > 0 ? "OCR extracting..." : "Queue idle",
      accent: "#0284C7",
      iconBg: "rgba(2, 132, 199, 0.12)",
      iconBorder: "rgba(2, 132, 199, 0.24)",
      onClick: () => navigate("/invoice/uploads"),
      icon: (
        <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
          <circle cx="12" cy="12" r="10" />
          <polyline points="12 6 12 12 16 14" />
        </svg>
      ),
    },
    {
      key: "archived",
      label: "Archived & Verified",
      value: stats.archived,
      subtitle: `${stats.total > 0 ? Math.round((stats.archived / stats.total) * 100) : 0}% completion rate`,
      accent: "#16A34A",
      iconBg: "rgba(22, 163, 74, 0.12)",
      iconBorder: "rgba(22, 163, 74, 0.24)",
      onClick: () => navigate("/invoice/archive"),
      icon: (
        <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
          <polyline points="21 8 21 21 3 21 3 8" />
          <rect x="1" y="3" width="22" height="5" />
          <line x1="10" y1="12" x2="14" y2="12" />
        </svg>
      ),
    },
    {
      key: "value",
      label: "Extracted Value",
      value: formatINR(totalValue),
      subtitle: stats.failed > 0 ? `${stats.failed} failed OCR` : "Zero failed OCR",
      accent: "#7C3AED",
      iconBg: "rgba(124, 58, 237, 0.12)",
      iconBorder: "rgba(124, 58, 237, 0.24)",
      onClick: () => navigate("/invoice/analytics"),
      icon: (
        <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
          <line x1="18" y1="20" x2="18" y2="10" />
          <line x1="12" y1="20" x2="12" y2="4" />
          <line x1="6" y1="20" x2="6" y2="14" />
        </svg>
      ),
    },
  ];

  const tabs = [
    { key: "ALL", label: "All", count: stats.total },
    { key: "PENDING", label: "Pending", count: stats.pending },
    { key: "PROCESSING", label: "Processing", count: stats.processing },
    { key: "ARCHIVED", label: "Archived", count: stats.archived },
    { key: "FAILED", label: "Failed", count: stats.failed },
  ];

  const maxVendorTotal = topVendors[0]?.total || 1;

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "18px",
        padding: "14px 20px 28px 20px",
        animation: "fadeIn 0.4s ease-out",
      }}
    >
      {/* HRMS-Standard KPI Stat Cards Grid */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(185px, 1fr))",
          gap: "14px",
        }}
      >
        {statCards.map((card) => (
          <div
            key={card.key}
            onClick={card.onClick}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => e.key === "Enter" && card.onClick()}
            style={{
              cursor: "pointer",
              position: "relative",
              overflow: "hidden",
              padding: "16px 18px 14px 18px",
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              gap: "10px",
              borderRadius: "14px",
              border: "1px solid var(--border-glass)",
              background: "var(--bg-glass)",
              boxShadow: "var(--shadow-sm), var(--glass-highlight)",
              backdropFilter: "var(--glass-blur)",
              transition: "transform 0.2s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.2s ease",
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.transform = "translateY(-2px)";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.transform = "translateY(0)";
            }}
          >
            <div
              style={{
                position: "absolute",
                top: 0,
                left: 0,
                right: 0,
                height: "3px",
                background: card.accent,
                opacity: 0.75,
              }}
            />
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "10px" }}>
              <p
                style={{
                  color: "var(--text-muted)",
                  fontSize: "11px",
                  fontWeight: 700,
                  textTransform: "uppercase",
                  letterSpacing: "0.06em",
                  margin: 0,
                  lineHeight: 1.2,
                }}
              >
                {card.label}
              </p>
              <div
                style={{
                  background: card.iconBg,
                  border: `1px solid ${card.iconBorder}`,
                  color: card.accent,
                  width: "34px",
                  height: "34px",
                  borderRadius: "10px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
              >
                {card.icon}
              </div>
            </div>
            <div
              style={{
                display: "flex",
                alignItems: "baseline",
                justifyContent: "space-between",
                gap: "8px",
                flexWrap: "wrap",
                minWidth: 0,
              }}
            >
              <h3
                style={{
                  fontSize: "26px",
                  fontWeight: 800,
                  color: "var(--text-primary)",
                  margin: 0,
                  letterSpacing: "-0.5px",
                  lineHeight: 1.05,
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                {card.value}
              </h3>
              <span style={{ fontSize: "11.5px", fontWeight: 500, color: "var(--text-muted)", whiteSpace: "nowrap" }}>
                {card.subtitle}
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* Main Glass Highlights Card: Invoice Activity & Queue */}
      <div
        style={{
          padding: "20px 22px",
          display: "flex",
          flexDirection: "column",
          gap: "14px",
          background: "var(--bg-glass)",
          border: "1px solid var(--border-glass)",
          borderRadius: "14px",
          boxShadow: "var(--shadow-md)",
          backdropFilter: "var(--glass-blur)",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "12px",
          }}
        >
          <h3
            style={{
              fontSize: "18px",
              fontWeight: 700,
              margin: 0,
              color: "var(--text-primary)",
              display: "flex",
              alignItems: "center",
              gap: "8px",
            }}
          >
            <svg width="18" height="18" fill="none" stroke="var(--accent-primary, #2563EB)" strokeWidth="2.2" viewBox="0 0 24 24">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <polyline points="14 2 14 8 20 8" />
              <line x1="16" y1="13" x2="8" y2="13" />
              <line x1="16" y1="17" x2="8" y2="17" />
            </svg>
            Invoice Queue &amp; Highlights
          </h3>

          <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
            <div
              style={{
                display: "inline-flex",
                gap: "4px",
                padding: "4px",
                borderRadius: "9999px",
                background: "var(--glass-btn-bg)",
                border: "1px solid var(--border-subtle)",
                boxShadow: "var(--glass-highlight)",
                flexWrap: "wrap",
              }}
            >
              {tabs.map((tab) => {
                const isActive = activeTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setActiveTab(tab.key)}
                    style={{
                      border: "none",
                      cursor: "pointer",
                      padding: "5px 12px",
                      borderRadius: "9999px",
                      fontSize: "12px",
                      fontWeight: isActive ? 700 : 600,
                      background: isActive ? "var(--accent-primary, #2563EB)" : "transparent",
                      color: isActive ? "#ffffff" : "var(--text-secondary)",
                      transition: "all 0.15s ease",
                    }}
                  >
                    {tab.label} ({tab.count})
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => navigate("/invoice/uploads")}
              style={{
                border: "none",
                cursor: "pointer",
                padding: "7px 14px",
                borderRadius: "10px",
                fontSize: "12.5px",
                fontWeight: 600,
                background: "var(--accent-primary, #2563EB)",
                color: "#ffffff",
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
              }}
            >
              + Upload Invoice
            </button>
          </div>
        </div>

        {filteredDocs.length === 0 ? (
          <div
            style={{
              padding: "28px 16px",
              textAlign: "center",
              color: "var(--text-muted)",
              fontSize: "13px",
              borderRadius: "10px",
              border: "1px dashed var(--border-subtle)",
            }}
          >
            No invoices found in this filter. Upload a PDF or image to start OCR extraction.
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            {filteredDocs.map((doc) => {
              const { vendorName, invoiceNo, grandTotal } = getDocSummary(doc);
              const meta = STATUS_META[doc.status] || {
                label: doc.status || "Unknown",
                color: "#64748B",
                bg: "rgba(100, 116, 139, 0.12)",
              };
              const targetRoute =
                doc.status === "PENDING_VALIDATION"
                  ? "/invoice/validation"
                  : doc.status === "ARCHIVED"
                    ? "/invoice/archive"
                    : "/invoice/uploads";

              return (
                <div
                  key={doc.document_id}
                  onClick={() => navigate(targetRoute, { state: { autoSelectDocId: doc.document_id } })}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) =>
                    e.key === "Enter" &&
                    navigate(targetRoute, { state: { autoSelectDocId: doc.document_id } })
                  }
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "12px",
                    padding: "11px 14px",
                    borderRadius: "10px",
                    border: "1px solid var(--border-subtle)",
                    background: "var(--bg-card, #ffffff)",
                    cursor: "pointer",
                    transition: "border-color 0.15s ease, transform 0.15s ease",
                  }}
                >
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div
                      style={{
                        fontSize: "13.5px",
                        fontWeight: 600,
                        color: "var(--text-primary)",
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      }}
                    >
                      {vendorName}
                    </div>
                    <div style={{ fontSize: "11.5px", color: "var(--text-muted)", marginTop: "2px" }}>
                      Invoice #{invoiceNo} • {formatRelativeTime(doc.created_at)}
                    </div>
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: "12px", flexShrink: 0 }}>
                    <span
                      style={{
                        fontSize: "13px",
                        fontWeight: 700,
                        color: "var(--text-primary)",
                        fontVariantNumeric: "tabular-nums",
                      }}
                    >
                      {grandTotal > 0 ? formatINR(grandTotal) : "—"}
                    </span>
                    <span
                      style={{
                        fontSize: "11px",
                        fontWeight: 700,
                        padding: "3px 10px",
                        borderRadius: "9999px",
                        color: meta.color,
                        background: meta.bg,
                      }}
                    >
                      {meta.label}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Bottom 2-Column Glass Breakdown Cards */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
          gap: "16px",
        }}
      >
        <div
          style={{
            padding: "20px 22px",
            background: "var(--bg-glass)",
            border: "1px solid var(--border-glass)",
            borderRadius: "14px",
            boxShadow: "var(--shadow-md)",
            backdropFilter: "var(--glass-blur)",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px" }}>
            <h4 style={{ margin: 0, fontSize: "15px", fontWeight: 700, color: "var(--text-primary)" }}>
              Top Vendors by Extracted Value
            </h4>
            <button
              type="button"
              onClick={() => navigate("/invoice/analytics")}
              style={{
                border: "none",
                background: "transparent",
                color: "var(--accent-primary, #2563EB)",
                fontSize: "12px",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              View Analytics →
            </button>
          </div>
          {topVendors.length === 0 ? (
            <p style={{ margin: 0, fontSize: "12.5px", color: "var(--text-muted)" }}>
              No extracted vendor totals available yet.
            </p>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              {topVendors.map((v) => {
                const pct = Math.max(6, Math.round((v.total / maxVendorTotal) * 100));
                return (
                  <div key={v.name}>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        fontSize: "12.5px",
                        marginBottom: "4px",
                      }}
                    >
                      <span
                        style={{
                          fontWeight: 600,
                          color: "var(--text-primary)",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                          maxWidth: "65%",
                        }}
                      >
                        {v.name} ({v.count})
                      </span>
                      <span style={{ fontWeight: 700, color: "var(--text-primary)", fontVariantNumeric: "tabular-nums" }}>
                        {formatINR(v.total)}
                      </span>
                    </div>
                    <div
                      style={{
                        height: "7px",
                        borderRadius: "9999px",
                        background: "var(--border-subtle)",
                        overflow: "hidden",
                      }}
                    >
                      <div
                        style={{
                          width: `${pct}%`,
                          height: "100%",
                          borderRadius: "9999px",
                          background: "var(--accent-primary, #2563EB)",
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div
          style={{
            padding: "20px 22px",
            background: "var(--bg-glass)",
            border: "1px solid var(--border-glass)",
            borderRadius: "14px",
            boxShadow: "var(--shadow-md)",
            backdropFilter: "var(--glass-blur)",
          }}
        >
          <h4 style={{ margin: "0 0 14px 0", fontSize: "15px", fontWeight: 700, color: "var(--text-primary)" }}>
            OCR Pipeline Summary
          </h4>
          <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
            {[
              { label: "Pending Validation", count: stats.pending, color: "#D97706", to: "/invoice/validation" },
              { label: "Processing / Uploading", count: stats.processing, color: "#0284C7", to: "/invoice/uploads" },
              { label: "Archived & Verified", count: stats.archived, color: "#16A34A", to: "/invoice/archive" },
              { label: "Failed OCR", count: stats.failed, color: "#DC2626", to: "/invoice/uploads" },
            ].map((row) => {
              const pct = stats.total > 0 ? Math.round((row.count / stats.total) * 100) : 0;
              return (
                <div
                  key={row.label}
                  onClick={() => navigate(row.to)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => e.key === "Enter" && navigate(row.to)}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    padding: "9px 12px",
                    borderRadius: "10px",
                    border: "1px solid var(--border-subtle)",
                    background: "var(--bg-card, #ffffff)",
                    cursor: "pointer",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <span
                      style={{
                        width: "9px",
                        height: "9px",
                        borderRadius: "50%",
                        background: row.color,
                        flexShrink: 0,
                      }}
                    />
                    <span style={{ fontSize: "12.5px", fontWeight: 600, color: "var(--text-primary)" }}>
                      {row.label}
                    </span>
                  </div>
                  <span style={{ fontSize: "12.5px", fontWeight: 700, color: "var(--text-muted)", fontVariantNumeric: "tabular-nums" }}>
                    {row.count} ({pct}%)
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
