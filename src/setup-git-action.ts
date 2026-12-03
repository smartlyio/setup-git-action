import * as core from '@actions/core'
import * as exec from '@actions/exec'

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

  core.info('Setting up git config for token authentication')
  await exec.exec('git', [
    'config',
    'http.https://github.com/.extraheader',
    `AUTHORIZATION: ${authHeader(token)}`
  ])
}

export async function cleanupGitAction(): Promise<void> {
  core.info('Unsetting git config')
  await exec.exec('git', ['config', '--unset', 'user.email'])
  await exec.exec('git', ['config', '--unset', 'user.name'])
  await exec.exec('git', [
    'config',
    '--unset',
    'http.https://github.com/.extraheader'
  ])
}
