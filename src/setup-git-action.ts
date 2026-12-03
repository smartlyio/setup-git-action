import * as core from '@actions/core'
import * as exec from '@actions/exec'

const GIT_EXTRAHEADER_KEY = 'http.https://github.com/.extraheader'

export function authHeader(token: string): string {
  return `basic ${Buffer.from(`x-access-token:${token}`).toString('base64')}`
}

export async function setupGitAction(
  email: string,
  username: string,
  token: string
): Promise<void> {
  core.info('Setting up git config for commit user')
  await exec.exec('git', ['config', 'user.email', email])
  await exec.exec('git', ['config', 'user.name', username])

  // actions/checkout already persists its own extraheader in an included config file.
  // Git sends every value, so a second Authorization header makes GitHub reject the push with 400.
  const headerExists =
    (await exec.exec('git', ['config', '--get', GIT_EXTRAHEADER_KEY], {
      ignoreReturnCode: true
    })) === 0
  if (headerExists) {
    core.info(
      'git extraheader already set (e.g. by actions/checkout); not adding another'
    )
    core.saveState('skipExtraheaderUnset', 'true')
  } else {
    core.info('Setting up git config for token authentication')
    await exec.exec('git', [
      'config',
      GIT_EXTRAHEADER_KEY,
      `AUTHORIZATION: ${authHeader(token)}`
    ])
  }
}

export async function cleanupGitAction(): Promise<void> {
  core.info('Unsetting git config')
  await exec.exec('git', ['config', '--unset', 'user.email'])
  await exec.exec('git', ['config', '--unset', 'user.name'])

  if (core.getState('skipExtraheaderUnset') === 'true') {
    core.info('extraheader was not set by this action; leaving it alone')
    return
  }
  await exec.exec('git', ['config', '--unset', GIT_EXTRAHEADER_KEY])
}
