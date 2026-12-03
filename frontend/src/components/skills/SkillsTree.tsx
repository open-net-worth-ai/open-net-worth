import { Badge, Button, Loading, Text, TextField } from '../ui'
import type { SelectedFile, Skill, SkillBundle } from '../../types/skills'
import { FileTree } from './FileTree'
import { EntityRow } from '../../lucius/EntityRow'
import { ChevronRight } from '../../ui/icons'
import { useT } from '../../i18n'

interface SkillsTreeProps {
  skills: Skill[]
  selectedSkillId: string | null
  selectedFile: SelectedFile | null
  onSelectSkill: (skillId: string) => void
  onSelectFile: (file: SelectedFile) => void
  onCreateFirstSkill: () => void
  searchQuery: string
  onSearchChange: (q: string) => void
  bundles: Record<string, SkillBundle>
  bundleLoading: Record<string, boolean>
  onExpandSkill: (skillId: string) => void
  expandedSkills: Set<string>
}

/**
 * Left panel: search bar + flat skill list, each row with a file sub-tree.
 *
 * Rows are role="treeitem" for a11y. EVERY skill has a tree (at minimum SKILL.md);
 * the chevron toggles the FileTree. Bundles are prefetched in bulk by the parent, so expanding
 * is instant (no per-skill spinner).
 */
export function SkillsTree({
  skills,
  selectedSkillId,
  selectedFile,
  onSelectSkill,
  onSelectFile,
  onCreateFirstSkill,
  searchQuery,
  onSearchChange,
  bundles,
  bundleLoading,
  onExpandSkill,
  expandedSkills,
}: SkillsTreeProps) {
  const t = useT()
  const query = searchQuery.trim().toLowerCase()
  const filtered = query
    ? skills.filter(
        (s) =>
          s.name.toLowerCase().includes(query) ||
          (s.description || '').toLowerCase().includes(query),
      )
    : skills

  // Sort: built-ins first, then alphabetical by name.
  const sorted = filtered.slice().sort((a, b) => {
    const ba = a.author === 'builtin' ? 0 : 1
    const bb = b.author === 'builtin' ? 0 : 1
    return ba - bb || a.name.localeCompare(b.name)
  })

  return (
    <nav className="skills-tree" aria-label={t('skills.tree.aria')}>
      <div className="tree-search-bar">
        <TextField
          value={searchQuery}
          placeholder={t('skills.tree.searchPlaceholder')}
          onChange={(e) => onSearchChange(e.target.value)}
          aria-label={t('skills.tree.searchAria')}
        />
      </div>

      <div className="tree-body" role="tree">
        {skills.length === 0 ? (
          <div style={{ padding: 'var(--space-4)' }}>
            <Text tone="faint" size="xs">
              {t('skills.tree.empty')}
            </Text>
            <Button variant="secondary" size="sm" onClick={onCreateFirstSkill}>
              {t('skills.tree.createFirst')}
            </Button>
          </div>
        ) : filtered.length === 0 ? (
          <div style={{ padding: 'var(--space-4)' }}>
            <Text tone="faint" size="xs">
              {t('skills.tree.noMatch', { query: searchQuery })}
            </Text>
          </div>
        ) : (
          <>
            {sorted.map((skill) => (
              <SkillTreeRow
                key={skill.id}
                skill={skill}
                isSelected={selectedSkillId === skill.id}
                isExpanded={expandedSkills.has(skill.id)}
                selectedFile={selectedFile}
                bundle={bundles[skill.id] ?? null}
                bundleLoading={!!bundleLoading[skill.id]}
                onSelect={() => onSelectSkill(skill.id)}
                onToggleExpand={() => onExpandSkill(skill.id)}
                onSelectFile={onSelectFile}
              />
            ))}
          </>
        )}
      </div>
    </nav>
  )
}

function SkillTreeRow({
  skill,
  isSelected,
  isExpanded,
  selectedFile,
  bundle,
  bundleLoading,
  onSelect,
  onToggleExpand,
  onSelectFile,
}: {
  skill: Skill
  isSelected: boolean
  isExpanded: boolean
  selectedFile: SelectedFile | null
  bundle: SkillBundle | null
  bundleLoading: boolean
  onSelect: () => void
  onToggleExpand: () => void
  onSelectFile: (f: SelectedFile) => void
}) {
  const t = useT()
  // EVERY skill shows a file tree — consistency over the old single-file vs bundled split.
  // The minimum tree is just SKILL.md; script skills add scripts/ (manifest is derived server-side).
  // Optional agents/openai.yaml metadata is shown when the portable bundle contains it.
  const hasTree = true

  function handleClick() {
    onSelect()
  }

  function handleChevronClick(e: React.MouseEvent) {
    e.stopPropagation()
    onToggleExpand()
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      handleClick()
    } else if (e.key === 'ArrowRight' && hasTree && !isExpanded) {
      e.preventDefault()
      onToggleExpand()
    } else if (e.key === 'ArrowLeft' && hasTree && isExpanded) {
      e.preventDefault()
      onToggleExpand()
    }
  }

  // EntityRow is a TRANSPARENT wrapper: it renders the host <button> itself and stamps
  // data-entity-id + draggable + data-ctx-*, which is what makes a skill @-mentionable,
  // right-clickable ("Ask Lucius about this") and draggable into the dock. The "/" verb
  // surface already worked; this adds the "@" entity surface the descriptor also declares.
  return (
    <>
      <EntityRow
        as="button"
        htmlType="button"
        role="treeitem"
        aria-selected={isSelected}
        aria-expanded={hasTree ? isExpanded : undefined}
        className={`skill-tree-row${isSelected ? ' skill-tree-row--selected' : ''}`}
        onClick={handleClick}
        onKeyDown={handleKeyDown}
        title={skill.description || skill.name}
        type="skill"
        id={skill.id}
        label={skill.name || '(unnamed)'}
        item={skill}
        toFields={(it) => ({
          name: it.name,
          description: it.description,
          enabled: it.enabled ? 'on' : 'off',
        })}
        search={`${skill.name} ${skill.description ?? ''}`}
        sublabel={skill.enabled ? t('skills.tree.sublabelOn') : t('skills.tree.sublabelOff')}
      >
        {/* Chevron — only for script skills */}
        {hasTree ? (
          <span
            className={`skill-tree-row__chevron${isExpanded ? ' skill-tree-row__chevron--open' : ''}`}
            onClick={handleChevronClick}
            role="button"
            tabIndex={-1}
            aria-label={isExpanded ? t('skills.tree.collapse') : t('skills.tree.expand')}
          >
            <ChevronRight size="1em" />
          </span>
        ) : (
          <span
            className="skill-tree-row__chevron skill-tree-row__chevron--placeholder"
            aria-hidden
          >
            <ChevronRight size="1em" />
          </span>
        )}

        <span className="skill-tree-row__name">{skill.name || t('skills.tree.unnamed')}</span>

        {/* Status badges */}
        <span className="skill-tree-row__badge">
          {!skill.enabled && <Badge tone="muted">{t('skills.tree.off')}</Badge>}
        </span>
      </EntityRow>

      {/* File tree — rendered when expanded and bundle is loaded */}
      {hasTree && isExpanded && (
        <div role="group">
          {bundleLoading ? (
            <div style={{ paddingLeft: 'var(--space-8)', paddingTop: 'var(--space-2)' }}>
              <Loading label={t('skills.tree.loadingBundle')} />
            </div>
          ) : bundle ? (
            <FileTree
              bundle={bundle}
              skillId={skill.id}
              selectedFile={selectedFile}
              onSelectFile={onSelectFile}
            />
          ) : (
            <div
              style={{ paddingLeft: 'var(--space-8)', padding: 'var(--space-2) var(--space-8)' }}
            >
              <Text tone="faint" size="xs">
                {t('skills.tree.bundleFailed')}
              </Text>
            </div>
          )}
        </div>
      )}
    </>
  )
}
