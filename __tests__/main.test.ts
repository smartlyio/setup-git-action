import {exec} from '@actions/exec'
import * as fssync from 'fs'
import * as path from 'path'
import {mocked} from 'jest-mock'

import {
  authHeader,
  cleanupGitAction,
  setupGitAction
} from '../src/setup-git-action'

const state: Record<string, string> = {}
jest.mock('@actions/core', () => ({
  info: jest.fn(),
  warning: jest.fn(),
  saveState: jest.fn((key: string, value: string) => {
    state[key] = value
  }),
  getState: jest.fn((key: string) => state[key] ?? '')
}))

jest.mock('@actions/exec', () => ({
  exec: jest.fn()
}))

let runnerTempDir: string | null = null
const originalDirectory = process.cwd()
const OLD_ENV = process.env
beforeEach(() => {
  jest.clearAllMocks()
  for (const key of Object.keys(state)) delete state[key]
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

  test('setupGitAction sets extraheader when none exists', async () => {
    const email = 'user@example.com'
    const username = 'Example User'
    const token = 'definitely a github token'

    const mockExec = mocked(exec)
    mockExec.mockResolvedValue(1) // `git config --get` not found

    await setupGitAction(email, username, token)

    expect(mockExec.mock.calls.length).toEqual(4)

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
      ['config', '--get', 'http.https://github.com/.extraheader'],
      {ignoreReturnCode: true}
    ])
    expect(mockExec.mock.calls[3]).toEqual([
      'git',
      [
        'config',
        'http.https://github.com/.extraheader',
        `AUTHORIZATION: ${authHeader(token)}`
      ]
    ])
  })

  test('setupGitAction skips extraheader when actions/checkout already set one', async () => {
    const email = 'user@example.com'
    const username = 'Example User'
    const token = 'definitely a github token'

    const mockExec = mocked(exec)
    mockExec.mockResolvedValue(0) // `git config --get` found an existing value

    await setupGitAction(email, username, token)

    expect(mockExec.mock.calls.length).toEqual(3)
    expect(mockExec.mock.calls[2]).toEqual([
      'git',
      ['config', '--get', 'http.https://github.com/.extraheader'],
      {ignoreReturnCode: true}
    ])
  })

  test('cleanupGitAction unsets extraheader when this action set it', async () => {
    const mockExec = mocked(exec)
    mockExec.mockResolvedValue(1) // simulate no pre-existing extraheader during setup

    await setupGitAction('user@example.com', 'Example User', 'token')
    mockExec.mockClear()

    await cleanupGitAction()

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

  test('cleanupGitAction leaves extraheader alone when actions/checkout set it', async () => {
    const mockExec = mocked(exec)
    mockExec.mockResolvedValue(0) // simulate pre-existing extraheader during setup

    await setupGitAction('user@example.com', 'Example User', 'token')
    mockExec.mockClear()

    await cleanupGitAction()

    expect(mockExec.mock.calls.length).toEqual(2)
    expect(mockExec.mock.calls[0]).toEqual([
      'git',
      ['config', '--unset', 'user.email']
    ])
    expect(mockExec.mock.calls[1]).toEqual([
      'git',
      ['config', '--unset', 'user.name']
    ])
  })
})
