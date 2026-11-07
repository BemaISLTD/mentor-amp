import { useEffect, useRef, useState } from 'react'
import { Bell, ChevronDown, LogOut, Search } from 'lucide-react'
import { useApp } from '../../context/useApp'
import { useApi } from '../../api/ApiProvider'
import { useWorkspace } from '../../api/WorkspaceContext'
import { IllustrativeBadge } from '../ui/IllustrativeBadge'

export function Topbar({ variant = 'default', contextLabel, showProductFilter = false, searchValue = '', onSearchChange, searchPlaceholder = 'Search models, versions, owners...' }: { variant?: 'default' | 'library' | 'model-workspace' | 'mentor' | 'admin'; contextLabel: string; showProductFilter?: boolean; searchValue?: string; onSearchChange?: (value: string) => void; searchPlaceholder?: string }) {
  const { notify } = useApp()
  const { user, signOut } = useApi()
  const { projects, project, selectProject, activeProduct, setActiveProduct, products, systemStatus, systemStatusError, systemStatusLoading } = useWorkspace()
  const initials = user?.full_name.split(/\s+/).map(part => part[0]).join('').slice(0, 2).toUpperCase() || 'U'
  const [workspaceMenuOpen, setWorkspaceMenuOpen] = useState(false)
  const workspacePickerRef = useRef<HTMLDivElement | null>(null)
  const workspaceTriggerRef = useRef<HTMLButtonElement | null>(null)

  useEffect(() => {
    setWorkspaceMenuOpen(false)
  }, [contextLabel])

  useEffect(() => {
    if (!workspaceMenuOpen) return
    const handlePointerDown = (event: PointerEvent) => {
      if (!workspacePickerRef.current?.contains(event.target as Node)) setWorkspaceMenuOpen(false)
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setWorkspaceMenuOpen(false)
        workspaceTriggerRef.current?.focus()
      }
    }
    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [workspaceMenuOpen])

  return <header className={`topbar max-[760px]:gap-2 ${variant === 'library' ? 'topbar-library min-h-[76px]' : ''}`}>
    <div className="topbar-context-group">
      <div className="context-pill topbar-context-pill">
        <div className="topbar-workspace-picker" ref={workspacePickerRef}>
          <button
            ref={workspaceTriggerRef}
            type="button"
            className="topbar-workspace-trigger"
            aria-label="Select workspace"
            aria-haspopup="true"
            aria-expanded={workspaceMenuOpen}
            disabled={projects.length === 0}
            onClick={() => setWorkspaceMenuOpen(open => !open)}
          >
            Workspace <ChevronDown size={13} aria-hidden="true" />
          </button>
          {workspaceMenuOpen && <div className="topbar-workspace-menu" role="group" aria-label="Workspaces">
            {projects.map(item => <button
              type="button"
              aria-pressed={item.id === project?.id}
              key={item.id}
              onClick={() => {
                selectProject(item.id)
                setWorkspaceMenuOpen(false)
                workspaceTriggerRef.current?.focus()
              }}
            >{item.name}</button>)}
          </div>}
        </div>
        <span className="topbar-context-separator" aria-hidden="true">·</span>
        <span className="topbar-context-label">{contextLabel}</span>
        {showProductFilter && <>
          <span className="topbar-context-separator topbar-product-separator" aria-hidden="true">·</span>
          <select
            id="global-product-filter"
            className="topbar-context-select topbar-product-select"
            aria-label="Filter by product"
            value={activeProduct}
            onChange={event => setActiveProduct(event.target.value)}
          >
            <option value="All">All products</option>
            {products.map(product => <option key={product} value={product}>{product}</option>)}
          </select>
        </>}
      </div>
      {variant === 'library' && <div className="global-search">
        <Search size={19} />
        <input value={searchValue} onChange={event => onSearchChange?.(event.target.value)} placeholder={searchPlaceholder} aria-label={searchPlaceholder} />
        <kbd className="max-[500px]:hidden">⌘ K</kbd>
      </div>}
    </div>
    <div className="topbar-actions max-[760px]:gap-2">
      {systemStatus && <span className="topbar-engine-status" title={`Backend ${systemStatus.status} · database ${systemStatus.database.status}${systemStatus.database.latency_ms == null ? '' : ` · ${systemStatus.database.latency_ms} ms`} · execution ${systemStatus.engine.execution_backend}`}>
        <i className={systemStatus.status === 'ok' ? 'is-healthy' : 'is-degraded'} />
        {systemStatus.engine.engine_version} · {systemStatus.engine.execution_backend.toUpperCase()}
        {systemStatus.database.latency_ms != null && ` · DB ${systemStatus.database.latency_ms} ms`}
      </span>}
      {systemStatusLoading && <span className="topbar-engine-status" role="status">Checking backend…</span>}
      {systemStatusError && <span className="topbar-engine-status is-degraded" role="alert" title={systemStatusError.message}>Backend unavailable</span>}
      {showProductFilter && activeProduct === 'MYGA' && <IllustrativeBadge />}
      <button className="icon-button has-dot" aria-label="Notifications" onClick={() => notify('No new notifications')}><Bell size={19} /></button>
      <button className="avatar max-[420px]:hidden" aria-label={`${initials}, signed-in user`} title={user?.email}>{initials}</button>
      <div className="profile-name max-[760px]:hidden"><strong>{user?.full_name}</strong><small>{user?.roles.join(', ')}</small></div>
      <button className="icon-button max-[760px]:hidden" aria-label="Sign out" title="Sign out" onClick={() => signOut()}><LogOut size={16} /></button>
    </div>
  </header>
}
