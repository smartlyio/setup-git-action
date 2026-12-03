import * as core from '@actions/core'
import * as exec from '@actions/exec'

const GIT_EXTRAHEADER_KEY = 'http.https://github.com/.extraheader'

export function authHeader(token: string): string {
  return `basic ${Buffer.from(`x-access-token:${token}`).toString('base64')}`
}

interface ExistingHeader {
  file: string
  value: string
}

// actions/checkout persists its own extraheader, sometimes in a config file
// it includes rather than the repo's main local config. git sends every
// configured value as its own Authorization header, so leaving an existing
// one in place alongside ours causes a 400 Duplicate header on push, while
// silently skipping ours would push with checkout's token instead of the
// one this action was given. So: find every existing occurrence (wherever
// its file lives), remove it, and restore it again on cleanup.
async function getExistingHeaders(): Promise<ExistingHeader[]> {
  const headers: ExistingHeader[] = []
  await exec.exec(
    'git',
    ['config', '--show-origin', '--get-all', GIT_EXTRAHEADER_KEY],
    {
      ignoreReturnCode: true,
      silent: true,
      listeners: {
        stdline: (line: string) => {
          const match = line.match(/^file:(\S+)\t(.*)$/)
          if (match) {
            core.setSecret(match[2])
            headers.push({file: match[1], value: match[2]})
          }
        }
      }
    }
  )
  return headers
}

export async function setupGitAction(
  email: string,
  username: string,
  token: string
): Promise<void> {
  core.info('Setting up git config for commit user')
  await exec.exec('git', ['config', 'user.email', email])
  await exec.exec('git', ['config', 'user.name', username])

  const existing = await getExistingHeaders()
  if (existing.length > 0) {
    core.info(
      `removing ${existing.length} pre-existing git extraheader(s) (e.g. set by actions/checkout) so this action's token is the one used for push`
    )
    for (const header of existing) {
      await exec.exec('git', [
        'config',
        '--file',
        header.file,
        '--unset-all',
        GIT_EXTRAHEADER_KEY
      ])
    }
    core.saveState('previousExtraheaders', JSON.stringify(existing))
  }

  core.info('Setting up git config for token authentication')
  await exec.exec('git', [
    'config',
    GIT_EXTRAHEADER_KEY,
    `AUTHORIZATION: ${authHeader(token)}`
  ])
}

export async function cleanupGitAction(): Promise<void> {
  core.info('Unsetting git config')
  await exec.exec('git', ['config', '--unset', 'user.email'])
  await exec.exec('git', ['config', '--unset', 'user.name'])
  await exec.exec('git', ['config', '--unset', GIT_EXTRAHEADER_KEY])

  const saved = core.getState('previousExtraheaders')
  if (saved) {
    const headers: ExistingHeader[] = JSON.parse(saved)
    core.info(
      `restoring ${headers.length} pre-existing git extraheader(s) removed during setup`
    )
    for (const header of headers) {
      await exec.exec('git', [
        'config',
        '--file',
        header.file,
        '--replace-all',
        GIT_EXTRAHEADER_KEY,
        header.value
      ])
    }
  }
}
