import {
  ArrowRight,
  Upload,
  X,
} from 'lucide-react'
import { useApp } from '../../context/useApp'
import { useApi } from '../../api/ApiProvider'
import { canImportData } from '../../api/permissions'
import { AssumptionsEngine } from '../input-library/AssumptionsEngine'
import './input-workflow-screens.css'

function RouteHeader({ eyebrow, title, description, action, onClose }) {
  return <header className="iw-page-header">
    <div><span className="iw-eyebrow">{eyebrow}</span><h1>{title}</h1><p>{description}</p></div>
    <div className="iw-header-actions">{action}{onClose && <button className="iw-close-preview" aria-label="Close import preview" onClick={onClose}><X size={20} /></button>}</div>
  </header>
}

function InputSubnav({ active, onNavigate }) {
  return <nav className="iw-subnav" aria-label="Input library pages">
    {['Input Library', 'Liability Inforce', 'Assumption Tables', 'Factor Tables'].map(item => <button key={item} className={active === item ? 'iw-subnav-active' : ''} onClick={() => onNavigate(item)}>{item}</button>)}
  </nav>
}

export function InputWorkflowScreen({ page, onNavigate, onReturnToProjection, onNotify, onOpenDataManager }) {
  if (page === 'Assumption Tables') return <AssumptionTablesScreen onNavigate={onNavigate} onReturnToProjection={onReturnToProjection} onNotify={onNotify} onOpenDataManager={onOpenDataManager} />
  if (page === 'Factor Tables') return <FactorTablesScreen onNavigate={onNavigate} onReturnToProjection={onReturnToProjection} onNotify={onNotify} onOpenDataManager={onOpenDataManager} />
  if (page === 'Import Inforce') return null
  return null
}

function AssumptionTablesScreen({ onNavigate, onReturnToProjection, onNotify, onOpenDataManager }) {
  const { projectionInputs } = useApp()
  const { user } = useApi()
  const uploadAllowed = canImportData(user?.roles ?? [])
  return <div className="iw-page">
    <InputSubnav active="Assumption Tables" onNavigate={onNavigate} />
    <RouteHeader eyebrow="Inputs / Assumption tables" title="Assumption tables" description="Inspect dimensions, effective dates, governance classification, and live engine lookups." action={<>{uploadAllowed && <button className="iw-primary-button" onClick={() => onOpenDataManager?.('assumption_table')}><Upload size={18} />Import assumption table</button>}<button className="iw-resource-action" onClick={onReturnToProjection}>Use pinned tables <ArrowRight size={17} /></button></>} />
    <AssumptionsEngine kind="assumption" onNotify={onNotify} onOpenDataManager={onOpenDataManager} onReturnToProjection={onReturnToProjection} />
    <div className="iw-sticky-selection"><span>{(projectionInputs.assumptionTableIds ?? []).length} assumption table(s) pinned in this session</span><button onClick={onReturnToProjection}>Return to projection setup <ArrowRight size={16} /></button></div>
  </div>
}

function FactorTablesScreen({ onNavigate, onReturnToProjection, onNotify, onOpenDataManager }) {
  const { projectionInputs } = useApp()
  const { user } = useApi()
  const uploadAllowed = canImportData(user?.roles ?? [])
  return <div className="iw-page">
    <InputSubnav active="Factor Tables" onNavigate={onNavigate} />
    <RouteHeader eyebrow="Inputs / Factor tables" title="Factor tables" description="Review registry factor tables, effective dates, dimensions, and governance before using them in a projection." action={<>{uploadAllowed && <button className="iw-primary-button" onClick={() => onOpenDataManager?.('factor_table')}><Upload size={18} />Import factor file</button>}<button className="iw-resource-action" onClick={onReturnToProjection}>Use pinned tables <ArrowRight size={17} /></button></>} />
    <AssumptionsEngine kind="factor" onNotify={onNotify} onOpenDataManager={onOpenDataManager} onReturnToProjection={onReturnToProjection} />
    <div className="iw-sticky-selection"><span>{(projectionInputs.factorTableIds ?? []).length} factor table(s) pinned in this session</span><button onClick={onReturnToProjection}>Return to projection setup <ArrowRight size={16} /></button></div>
  </div>
}
