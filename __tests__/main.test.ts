import {exec} from '@actions/exec'
import * as fssync from 'fs'
import * as path from 'path'
import {mocked} from 'jest-mock'

import {
  authHeader,
  cleanupGitAction,
  setupGitAction
} from '../src/setup-git-action'

jest.mock('@actions/core', () => ({
  info: jest.fn(),
  warning: jest.fn()
}))

jest.mock('@actions/exec', () => ({
  exec: jest.fn()
}))

let runnerTempDir: string | null = null
const originalDirectory = process.cwd()
const OLD_ENV = process.env
beforeEach(() => {
  jest.resetAllMocks()
  runnerTempDir = fssync.mkdtempSync(
    path.join(originalDirectory, 'runner-temp')
  )
  process.chdir(runnerTempDir)
  process.env = {...OLD_ENV}
})

afterEach(() => {
  process.chdir(originalDirectory)
  process.env = OLD_ENV
  fssync.rmdirSync(runnerTempDir as string, {recursive: true})
  runnerTempDir = null
})

describe('test setup-git-action', () => {
  describe('authHeader', () => {
    test('encodes token as basic auth header', () => {
      expect(authHeader('my-token')).toEqual(
        `basic ${Buffer.from('x-access-token:my-token').toString('base64')}`
      )
    })
  })

  test('setupGitAction', async () => {
    const email = 'user@example.com'
    const username = 'Example User'
    const token = 'definitely a github token'

    await setupGitAction(email, username, token)

    const mockExec = mocked(exec)
    expect(mockExec.mock.calls.length).toEqual(3)

    expect(mockExec.mock.calls[0]).toEqual([
      'git',
      ['config', 'user.email', email]
    ])
    expect(mockExec.mock.calls[1]).toEqual([
      'git',
      ['config', 'user.name', username]
    ])
    expect(mockExec.mock.calls[2]).toEqual([
      'git',
      [
        'config',
        'http.https://github.com/.extraheader',
        `AUTHORIZATION: ${authHeader(token)}`
      ]
    ])
  })

  test('cleanupGitAction', async () => {
    await cleanupGitAction()

    const mockExec = mocked(exec)
    expect(mockExec.mock.calls.length).toEqual(3)

    expect(mockExec.mock.calls[0]).toEqual([
      'git',
      ['config', '--unset', 'user.email']
    ])
    expect(mockExec.mock.calls[1]).toEqual([
      'git',
      ['config', '--unset', 'user.name']
    ])
    expect(mockExec.mock.calls[2]).toEqual([
      'git',
      ['config', '--unset', 'http.https://github.com/.extraheader']
    ])
  })
})
