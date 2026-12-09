import React, { useCallback, useEffect, useMemo, useState } from 'react';
import LoadingSpinner from '../LoadingSpinner';
import { api } from '../../services/api';

const formatRelativeTime = (dateStr) => {
    if (!dateStr) return 'Just now';
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return 'Just now';
    const diffMins = Math.floor((Date.now() - d.getTime()) / 60000);
    const timeStr = d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
    if (diffMins < 2) return `Just now (${timeStr})`;
    if (diffMins < 60) return `${diffMins}m ago`;
    const diffHrs = Math.floor(diffMins / 60);
    if (diffHrs < 24 && d.toDateString() === new Date().toDateString()) return `${diffHrs}h ago (${timeStr})`;
    return `${d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })} • ${timeStr}`;
};

export function OrganizationDashboardView({ employees = [], onViewChange }) {
    const [mediaItems, setMediaItems] = useState([]);
    const [notifStats, setNotifStats] = useState({
        totalNotifications: 0,
        sentNotifications: 0,
        failedNotifications: 0,
        pendingNotifications: 0,
        totalDevices: 0,
    });
    const [notifications, setNotifications] = useState([]);
    const [whatsappSettings, setWhatsappSettings] = useState(null);
    const [whatsappLogs, setWhatsappLogs] = useState([]);
    const [activeTab, setActiveTab] = useState('ALL');
    const [loading, setLoading] = useState(true);

    const loadOverview = useCallback(async () => {
        try {
            const [mediaRes, statsRes, histRes, waSettingsRes, waLogsRes] = await Promise.allSettled([
                api.getMedia(),
                api.getNotificationStats(),
                api.getNotificationHistory({ limit: 30 }),
                api.getWhatsAppSettings(),
                api.getWhatsAppLogs(),
            ]);

            if (mediaRes.status === 'fulfilled' && mediaRes.value) {
                const raw = mediaRes.value;
                const list = Array.isArray(raw) ? raw : (raw.data || raw.media || []);
                setMediaItems(list);
            }
            if (statsRes.status === 'fulfilled' && statsRes.value) {
                const d = statsRes.value.data || statsRes.value;
                if (d && typeof d === 'object') setNotifStats((prev) => ({ ...prev, ...d }));
            }
            if (histRes.status === 'fulfilled' && histRes.value) {
                const list = Array.isArray(histRes.value?.data)
                    ? histRes.value.data
                    : (Array.isArray(histRes.value) ? histRes.value : []);
                setNotifications(list);
            }
            if (waSettingsRes.status === 'fulfilled' && waSettingsRes.value) {
                setWhatsappSettings(waSettingsRes.value.data || waSettingsRes.value);
            }
            if (waLogsRes.status === 'fulfilled' && waLogsRes.value) {
                const list = Array.isArray(waLogsRes.value?.data)
                    ? waLogsRes.value.data
                    : (Array.isArray(waLogsRes.value) ? waLogsRes.value : []);
                setWhatsappLogs(list);
            }
        } catch (err) {
            console.error('Failed to load organization overview:', err);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadOverview();
    }, [loadOverview]);

    const go = (viewId) => {
        if (onViewChange) onViewChange(viewId);
    };

    const whatsappEnabled = Boolean(
        whatsappSettings?.enabled ?? whatsappSettings?.isEnabled ?? whatsappSettings?.autoSendEnabled
    );
    const attentionCount = (Number(notifStats.pendingNotifications) || 0) + (Number(notifStats.failedNotifications) || 0);

    const statCards = [
        {
            key: 'media',
            label: 'Media Gallery',
            value: mediaItems.length,
            subtitle: 'Field & site photos',
            icon: 'fa-images',
            accent: '#7C3AED',
            iconBg: 'rgba(124, 58, 237, 0.12)',
            iconBorder: 'rgba(124, 58, 237, 0.24)',
            onClick: () => go('media-view'),
            title: 'Open Photos & Media',
        },
        {
            key: 'notifications',
            label: 'Notifications Sent',
            value: notifStats.sentNotifications ?? 0,
            subtitle: `${notifStats.totalNotifications ?? 0} total dispatched`,
            icon: 'fa-bell',
            accent: '#2563EB',
            iconBg: 'rgba(37, 99, 235, 0.12)',
            iconBorder: 'rgba(37, 99, 235, 0.24)',
            onClick: () => go('notifications-view'),
            title: 'Open Notification Center',
        },
        {
            key: 'devices',
            label: 'Registered Devices',
            value: notifStats.totalDevices || employees.filter((e) => e?.fcmToken).length || 0,
            subtitle: 'Active push tokens',
            icon: 'fa-mobile-screen-button',
            accent: '#16A34A',
            iconBg: 'rgba(22, 163, 74, 0.12)',
            iconBorder: 'rgba(22, 163, 74, 0.24)',
            onClick: () => go('notifications-view'),
            title: 'View Device Push Coverage',
        },
        {
            key: 'whatsapp',
            label: 'WhatsApp Summary',
            value: whatsappLogs.length,
            subtitle: whatsappEnabled ? 'Auto-summary active' : 'Recent summary logs',
            icon: 'fa-comment-dots',
            accent: '#0284C7',
            iconBg: 'rgba(2, 132, 199, 0.12)',
            iconBorder: 'rgba(2, 132, 199, 0.24)',
            onClick: () => go('whatsapp-settings-view'),
            title: 'Configure WhatsApp Summary',
        },
        {
            key: 'attention',
            label: 'Pending / Failed',
            value: attentionCount,
            subtitle: attentionCount > 0 ? 'Alerts need review' : 'All alerts delivered',
            icon: 'fa-triangle-exclamation',
            accent: '#D97706',
            iconBg: 'rgba(217, 119, 6, 0.12)',
            iconBorder: 'rgba(217, 119, 6, 0.24)',
            onClick: () => go('notifications-view'),
            title: 'Inspect Pending or Failed Alerts',
        },
    ];

    const feedItems = useMemo(() => {
        const items = [];

        notifications.slice(0, 15).forEach((n) => {
            items.push({
                id: `notif-${n.id}`,
                kind: 'NOTIFICATIONS',
                badge: 'Notification',
                color: '#2563EB',
                bg: 'rgba(37, 99, 235, 0.12)',
                icon: 'fa-bell',
                title: n.title || 'Push Notification',
                subtitle: n.body || n.message || '',
                meta: n.recipientLabel || n.target || '',
                createdAt: n.createdAt,
                view: 'notifications-view',
            });
        });

        mediaItems.slice(0, 12).forEach((m, idx) => {
            items.push({
                id: `media-${m.id || idx}`,
                kind: 'MEDIA',
                badge: 'Media',
                color: '#7C3AED',
                bg: 'rgba(124, 58, 237, 0.12)',
                icon: 'fa-images',
                title: m.userName || m.employeeName || m.siteName || 'Field Photo Upload',
                subtitle: m.caption || m.address || m.siteName || 'Captured field media',
                meta: m.category || 'Photo',
                createdAt: m.createdAt || m.timestamp,
                view: 'media-view',
            });
        });

        whatsappLogs.slice(0, 10).forEach((w, idx) => {
            items.push({
                id: `wa-${w.id || idx}`,
                kind: 'WHATSAPP',
                badge: 'WhatsApp',
                color: '#0284C7',
                bg: 'rgba(2, 132, 199, 0.12)',
                icon: 'fa-comment-dots',
                title: w.recipient || w.phone || 'WhatsApp Summary',
                subtitle: w.message || w.status || 'Attendance summary dispatch',
                meta: w.status || 'LOGGED',
                createdAt: w.createdAt || w.sentAt,
                view: 'whatsapp-settings-view',
            });
        });

        return items
            .filter((it) => activeTab === 'ALL' || it.kind === activeTab)
            .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime())
            .slice(0, 20);
    }, [notifications, mediaItems, whatsappLogs, activeTab]);

    if (loading) {
        return <LoadingSpinner size={36} message="Loading organization overview..." minHeight="320px" />;
    }

    return (
        <div
            id="organization-dashboard-view"
            className="view active"
            style={{ display: 'flex', flexDirection: 'column', gap: '18px', paddingTop: '14px', animation: 'fadeIn 0.5s ease-out' }}
        >
            {/* KPI Cards Grid (HRMS Dashboard Standard) */}
            <div
                className="stats-grid"
                style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))',
                    gap: '14px',
                }}
            >
                {statCards.map((card) => (
                    <div
                        key={card.key}
                        className="stat-card glass"
                        onClick={card.onClick}
                        title={card.title}
                        style={{
                            cursor: 'pointer',
                            position: 'relative',
                            overflow: 'hidden',
                            padding: '16px 18px 14px 18px',
                            display: 'flex',
                            flexDirection: 'column',
                            justifyContent: 'space-between',
                            gap: '10px',
                            borderRadius: '14px',
                            border: '1px solid var(--border-glass)',
                            background: 'var(--bg-glass)',
                            boxShadow: 'var(--shadow-sm), var(--glass-highlight)',
                            transition: 'transform 0.2s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.2s ease',
                        }}
                    >
                        <div
                            style={{
                                position: 'absolute',
                                top: 0,
                                left: 0,
                                right: 0,
                                height: '3px',
                                background: card.accent,
                                opacity: 0.75,
                            }}
                        />
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
                            <p
                                style={{
                                    color: 'var(--text-muted)',
                                    fontSize: '11px',
                                    fontWeight: '700',
                                    textTransform: 'uppercase',
                                    letterSpacing: '0.06em',
                                    margin: 0,
                                    lineHeight: 1.2,
                                }}
                            >
                                {card.label}
                            </p>
                            <div
                                className="stat-icon"
                                style={{
                                    background: card.iconBg,
                                    border: `1px solid ${card.iconBorder}`,
                                    color: card.accent,
                                    width: '34px',
                                    height: '34px',
                                    borderRadius: '10px',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    fontSize: '14px',
                                    flexShrink: 0,
                                }}
                            >
                                <i className={`fa-solid ${card.icon}`}></i>
                            </div>
                        </div>
                        <div
                            className="stat-details"
                            style={{
                                display: 'flex',
                                alignItems: 'baseline',
                                justifyContent: 'space-between',
                                gap: '8px',
                                flexWrap: 'wrap',
                                minWidth: 0,
                            }}
                        >
                            <h3
                                style={{
                                    fontSize: '26px',
                                    fontWeight: '800',
                                    color: 'var(--text-primary)',
                                    margin: 0,
                                    letterSpacing: '-0.5px',
                                    lineHeight: 1.05,
                                    fontVariantNumeric: 'tabular-nums',
                                }}
                            >
                                {card.value}
                            </h3>
                            <span style={{ fontSize: '11.5px', fontWeight: '500', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                                {card.subtitle}
                            </span>
                        </div>
                    </div>
                ))}
            </div>

            {/* Organization Activity & Alerts Feed (Matches HRMS Highlights Card) */}
            <div
                className="glass dashboard-highlights-card"
                style={{
                    padding: '20px 22px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '14px',
                    background: 'var(--bg-glass)',
                    border: '1px solid var(--border-glass)',
                    borderRadius: '14px',
                    boxShadow: 'var(--shadow-md)',
                }}
            >
                <div
                    className="highlights-header-row"
                    style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: '12px',
                    }}
                >
                    <h3
                        style={{
                            fontSize: '18px',
                            fontWeight: '700',
                            margin: 0,
                            color: 'var(--text-primary)',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '8px',
                        }}
                    >
                        <i className="fa-solid fa-building" style={{ color: '#7C3AED' }}></i> Organization Activity &amp; Alerts
                    </h3>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', maxWidth: '100%' }}>
                        <div
                            style={{
                                display: 'inline-flex',
                                gap: '4px',
                                padding: '4px',
                                borderRadius: '9999px',
                                background: 'var(--glass-btn-bg)',
                                border: '1px solid var(--border-subtle)',
                                boxShadow: 'var(--glass-highlight)',
                                flexWrap: 'wrap',
                            }}
                        >
                            {[
                                { key: 'ALL', label: 'All' },
                                { key: 'NOTIFICATIONS', label: 'Notifications' },
                                { key: 'MEDIA', label: 'Media' },
                                { key: 'WHATSAPP', label: 'WhatsApp' },
                            ].map((tab) => {
                                const isActive = activeTab === tab.key;
                                return (
                                    <button
                                        key={tab.key}
                                        type="button"
                                        onClick={() => setActiveTab(tab.key)}
                                        style={{
                                            border: 'none',
                                            cursor: 'pointer',
                                            padding: '5px 12px',
                                            borderRadius: '9999px',
                                            fontSize: '12px',
                                            fontWeight: isActive ? '700' : '600',
                                            background: isActive ? '#7C3AED' : 'transparent',
                                            color: isActive ? '#ffffff' : 'var(--text-secondary)',
                                            transition: 'all 0.15s ease',
                                        }}
                                    >
                                        {tab.label}
                                    </button>
                                );
                            })}
                        </div>

                        <button
                            type="button"
                            className="btn btn-primary"
                            onClick={() => go('notifications-view')}
                            style={{ fontSize: '12.5px', padding: '7px 14px', borderRadius: '10px' }}
                        >
                            <i className="fa-solid fa-bell" style={{ marginRight: '6px' }}></i>
                            Send Notification
                        </button>
                    </div>
                </div>

                {feedItems.length === 0 ? (
                    <div
                        style={{
                            padding: '28px 16px',
                            textAlign: 'center',
                            color: 'var(--text-muted)',
                            fontSize: '13px',
                            borderRadius: '10px',
                            border: '1px dashed var(--border-subtle)',
                        }}
                    >
                        No recent organization alerts, media uploads, or WhatsApp logs found.
                    </div>
                ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                        {feedItems.map((item) => (
                            <div
                                key={item.id}
                                onClick={() => go(item.view)}
                                role="button"
                                tabIndex={0}
                                onKeyDown={(e) => e.key === 'Enter' && go(item.view)}
                                style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    gap: '12px',
                                    padding: '11px 14px',
                                    borderRadius: '10px',
                                    border: '1px solid var(--border-subtle)',
                                    background: 'var(--bg-card)',
                                    cursor: 'pointer',
                                }}
                            >
                                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0, flex: 1 }}>
                                    <div
                                        style={{
                                            width: '32px',
                                            height: '32px',
                                            borderRadius: '8px',
                                            background: item.bg,
                                            color: item.color,
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            flexShrink: 0,
                                            fontSize: '13px',
                                        }}
                                    >
                                        <i className={`fa-solid ${item.icon}`}></i>
                                    </div>
                                    <div style={{ minWidth: 0, flex: 1 }}>
                                        <div
                                            style={{
                                                fontSize: '13.5px',
                                                fontWeight: '600',
                                                color: 'var(--text-primary)',
                                                whiteSpace: 'nowrap',
                                                overflow: 'hidden',
                                                textOverflow: 'ellipsis',
                                            }}
                                        >
                                            {item.title}
                                        </div>
                                        <div
                                            style={{
                                                fontSize: '11.5px',
                                                color: 'var(--text-muted)',
                                                whiteSpace: 'nowrap',
                                                overflow: 'hidden',
                                                textOverflow: 'ellipsis',
                                            }}
                                        >
                                            {item.subtitle}
                                        </div>
                                    </div>
                                </div>

                                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexShrink: 0 }}>
                                    <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                                        {formatRelativeTime(item.createdAt)}
                                    </span>
                                    <span
                                        style={{
                                            fontSize: '10.5px',
                                            fontWeight: '700',
                                            padding: '3px 9px',
                                            borderRadius: '9999px',
                                            color: item.color,
                                            background: item.bg,
                                        }}
                                    >
                                        {item.badge}
                                    </span>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}

export default OrganizationDashboardView;
