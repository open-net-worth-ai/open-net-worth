import { useRef, useState } from 'react'
import { Badge, Button, Cluster, Modal, Stack, Text } from '../ui'
import { authFetch } from '../../api/client'
import type { Skill } from '../../types/skills'
import { useT } from '../../i18n'
import { Trans } from '../../i18n/Trans'

interface UploadSkillModalProps {
  onClose: () => void
  onInstalled: (skill: Skill) => void
}

/**
 * Upload a .zip ONW skill bundle.
 * State A: drop zone (drag-over → accent border) with hidden file input.
 * State B: installed-but-DISABLED banner + skill summary.
 * Errors shown inline (400/422/409 detail from the API).
 *
 * The installed skill is always DISABLED — the user must enable it via the detail pane toggle.
 */
export function UploadSkillModal({ onClose, onInstalled }: UploadSkillModalProps) {
  const t = useT()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [dragOver, setDragOver] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [installed, setInstalled] = useState<Skill | null>(null)

  async function uploadFile(file: File) {
    if (!file.name.endsWith('.zip')) {
      setUploadError(t('skills.upload.zipOnly'))
      return
    }
    setUploading(true)
    setUploadError(null)
    const form = new FormData()
    form.append('file', file)
    try {
      const res = await authFetch('/api/skills/upload', { method: 'POST', body: form })
      if (!res.ok) {
        const d = await res.json().catch(() => null)
        const detail =
          typeof d?.detail === 'string'
            ? d.detail
            : Array.isArray(d?.detail)
              ? d.detail.map((x: { msg?: string }) => x.msg).join('; ')
              : t('skills.upload.failed', { status: res.status })
        setUploadError(detail)
        return
      }
      const d = await res.json()
      const skill: Skill = d.skill
      setInstalled(skill)
    } catch {
      setUploadError(t('skills.common.unreachable'))
    } finally {
      setUploading(false)
    }
  }

  async function downloadTemplate() {
    try {
      const res = await authFetch('/api/skills/template')
      if (!res.ok) return
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = 'skill-template.zip'
      a.click()
      URL.revokeObjectURL(url)
    } catch {
      /* best-effort download */
    }
  }

  function onFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (file) void uploadFile(file)
    // Reset input so re-selecting the same file fires onChange again.
    e.target.value = ''
  }

  function onDrop(e: React.DragEvent) {
    e.preventDefault()
    setDragOver(false)
    const file = e.dataTransfer.files?.[0]
    if (file) void uploadFile(file)
  }

  return (
    <Modal
      open
      size="md"
      title={t('skills.menu.upload')}
      onClose={onClose}
      footer={
        <Cluster justify="end" gap="--space-2">
          <Button variant="ghost" onClick={installed ? () => onInstalled(installed) : onClose}>
            {installed ? t('skills.upload.done') : t('skills.common.cancel')}
          </Button>
        </Cluster>
      }
    >
      <Stack gap="--space-5">
        {!installed ? (
          <>
            <Text tone="muted" size="sm">
              <Trans
                k="skills.upload.intro"
                values={{
                  code: (c) => <code>{c}</code>,
                  b: (c) => <strong>{c}</strong>,
                  link: (c) => (
                    <a
                      href="#"
                      onClick={(e) => {
                        e.preventDefault()
                        void downloadTemplate()
                      }}
                    >
                      {c}
                    </a>
                  ),
                }}
              />
            </Text>

            {/* Drop zone */}
            <div
              className={`upload-dropzone${dragOver ? ' upload-dropzone--drag-over' : ''}`}
              role="button"
              tabIndex={0}
              aria-label={t('skills.upload.dropAria')}
              onClick={() => !uploading && fileInputRef.current?.click()}
              onKeyDown={(e) => {
                if ((e.key === 'Enter' || e.key === ' ') && !uploading) {
                  e.preventDefault()
                  fileInputRef.current?.click()
                }
              }}
              onDragOver={(e) => {
                e.preventDefault()
                setDragOver(true)
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={onDrop}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".zip"
                className="upload-dropzone__input"
                onChange={onFileChange}
                aria-hidden="true"
              />
              {uploading ? (
                <Text tone="faint" size="sm">
                  {t('skills.upload.installing')}
                </Text>
              ) : (
                <>
                  <Text size="md" weight={600}>
                    {t('skills.upload.drop')}
                  </Text>
                  <Text tone="faint" size="sm">
                    {t('skills.upload.browse')}
                  </Text>
                </>
              )}
            </div>

            {uploadError && (
              <div role="alert">
                <Text tone="bad" size="sm">
                  {uploadError}
                </Text>
              </div>
            )}
          </>
        ) : (
          /* State B: installed banner */
          <Stack gap="--space-4">
            <div className="upload-installed-banner">
              <Text size="sm" weight={600}>
                <Trans
                  k="skills.upload.installedDisabled"
                  values={{ warn: (c) => <span style={{ color: 'var(--warn)' }}>{c}</span> }}
                />
              </Text>
            </div>

            <Stack gap="--space-2">
              <Text size="sm" weight={600}>
                {installed.name || t('skills.tree.unnamed')}
              </Text>
              {installed.description && (
                <Text tone="muted" size="sm">
                  {installed.description}
                </Text>
              )}
              <Cluster gap="--space-2" wrap>
                {installed.has_scripts && (
                  <Badge tone="neutral">{t('skills.upload.includesCode')}</Badge>
                )}
                <Badge tone="muted">{t('skills.detail.disabled')}</Badge>
                {installed.author && (
                  <Badge tone="muted">
                    {installed.author === 'builtin'
                      ? 'Open Net Worth' // i18n-ignore
                      : installed.author === 'lucius'
                        ? 'Lucius' // i18n-ignore
                        : t('skills.upload.authorYou')}
                  </Badge>
                )}
              </Cluster>
            </Stack>
          </Stack>
        )}
      </Stack>
    </Modal>
  )
}
