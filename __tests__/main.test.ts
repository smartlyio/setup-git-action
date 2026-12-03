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
const secrets: string[] = []
jest.mock('@actions/core', () => ({
  info: jest.fn(),
  warning: jest.fn(),
  setSecret: jest.fn((value: string) => {
    secrets.push(value)
  }),
  saveState: jest.fn((key: string, value: string) => {
    state[key] = value
  }),
  getState: jest.fn((key: string) => state[key] ?? '')
}))

jest.mock('@actions/exec', () => ({
  exec: jest.fn()
}))

const GIT_EXTRAHEADER_KEY = 'http.https://github.com/.extraheader'

let runnerTempDir: string | null = null
const originalDirectory = process.cwd()
const OLD_ENV = process.env
beforeEach(() => {
  jest.clearAllMocks()
  for (const key of Object.keys(state)) delete state[key]
  secrets.length = 0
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

// No pre-existing extraheader: the `--show-origin --get-all` probe finds nothing.
function mockNoExistingHeader(): void {
  mocked(exec).mockResolvedValue(1)
}

// One pre-existing extraheader living in `file`, reported via --show-origin.
function mockExistingHeader(file: string, value: string): void {
  mocked(exec).mockImplementation(async (cmd, args, options) => {
    if (args?.includes('--show-origin')) {
      options?.listeners?.stdline?.(`file:${file}\t${value}`)
    }
    return 0
  })
}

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

    mockNoExistingHeader()

    await setupGitAction(email, username, token)

    const mockExec = mocked(exec)
    expect(mockExec.mock.calls.length).toEqual(4)

    expect(mockExec.mock.calls[0]).toEqual([
      'git',
      ['config', 'user.email', email]
    ])
    expect(mockExec.mock.calls[1]).toEqual([
      'git',
      ['config', 'user.name', username]
    ])
    expect(mockExec.mock.calls[2][0]).toEqual('git')
    expect(mockExec.mock.calls[2][1]).toEqual([
      'config',
      '--show-origin',
      '--get-all',
      GIT_EXTRAHEADER_KEY
    ])
    expect(mockExec.mock.calls[2][2]?.silent).toEqual(true)
    expect(mockExec.mock.calls[3]).toEqual([
      'git',
      ['config', GIT_EXTRAHEADER_KEY, `AUTHORIZATION: ${authHeader(token)}`]
    ])

    expect(state.previousExtraheaders).toBeUndefined()
  })

  test('setupGitAction removes and replaces a pre-existing extraheader, without logging it', async () => {
    const email = 'user@example.com'
    const username = 'Example User'
    const token = 'definitely a github token'
    const existingFile = '/runner/tmp/checkout-included-config'
    const existingValue = 'AUTHORIZATION: basic dGhpcyBpcyBhIHNlY3JldA=='

    mockExistingHeader(existingFile, existingValue)

    await setupGitAction(email, username, token)

    const mockExec = mocked(exec)
    expect(mockExec.mock.calls[3]).toEqual([
      'git',
      ['config', '--file', existingFile, '--unset-all', GIT_EXTRAHEADER_KEY]
    ])
    expect(mockExec.mock.calls[4]).toEqual([
      'git',
      ['config', GIT_EXTRAHEADER_KEY, `AUTHORIZATION: ${authHeader(token)}`]
    ])

    // the raw existing header value must never be printed to the log, only masked as a secret
    expect(secrets).toContain(existingValue)
    const mockCore = jest.requireMock('@actions/core')
    for (const call of mockCore.info.mock.calls) {
      expect(call[0]).not.toContain(existingValue)
    }

    expect(JSON.parse(state.previousExtraheaders)).toEqual([
      {file: existingFile, value: existingValue}
    ])
  })

  test('cleanupGitAction unsets extraheader when nothing pre-existed', async () => {
    mockNoExistingHeader()

    await setupGitAction('user@example.com', 'Example User', 'token')
    mocked(exec).mockClear()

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
      ['config', '--unset', GIT_EXTRAHEADER_KEY]
    ])
  })

  test('cleanupGitAction restores a pre-existing extraheader that was removed during setup', async () => {
    const existingFile = '/runner/tmp/checkout-included-config'
    const existingValue = 'AUTHORIZATION: basic dGhpcyBpcyBhIHNlY3JldA=='

    mockExistingHeader(existingFile, existingValue)
    await setupGitAction('user@example.com', 'Example User', 'token')
    mocked(exec).mockClear()
    mocked(exec).mockResolvedValue(0)

    await cleanupGitAction()

    const mockExec = mocked(exec)
    expect(mockExec.mock.calls[2]).toEqual([
      'git',
      ['config', '--unset', GIT_EXTRAHEADER_KEY]
    ])
    expect(mockExec.mock.calls[3]).toEqual([
      'git',
      [
        'config',
        '--file',
        existingFile,
        '--replace-all',
        GIT_EXTRAHEADER_KEY,
        existingValue
      ]
    ])
  })
})
