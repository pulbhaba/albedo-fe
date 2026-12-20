import axios from 'axios'

import { getAuthApiUrl } from '../config/runtime'
import { readList } from '../domain/listState'
import { Message, msg } from '../i18n/message'
import { errorMessageFor, httpStatus, serverMessage } from '../i18n/serverErrors'

export type RoleRequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED'

export interface RoleRequest {
  id: string | number
  username?: string
  firstName?: string
  lastName?: string
  requestedRole: string
  evidence: string
  status: RoleRequestStatus
  resolvedAt?: string
}

export interface RoleRequestStatusMap {
  PENDING: 'PENDING'
  APPROVED: 'APPROVED'
  REJECTED: 'REJECTED'
}

const EDITOR_ROLE = 'ROLE_EDITOR'
export const ROLE_REQUEST_STATUS: RoleRequestStatusMap = {
  PENDING: 'PENDING',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED'
}

function endpoint (path: string): string {
  return `${getAuthApiUrl()}${path}`
}

/**
 * A localised message for a failed role request call. The auth service's text
 * is not shown; `fallbackKey` names the message for failures without a more
 * specific meaning.
 */
export function getApiErrorMessage (error: unknown, fallbackKey = 'errors.generic'): Message {
  return errorMessageFor(error, fallbackKey)
}

/**
 * Why the auth service refused a writer request that the page thought it
 * could send (for example from a stale second tab): a request is already
 * pending, or the account already has the role. `null` for anything else.
 */
export function duplicateRoleRequestMessage (error: unknown): Message | null {
  if (httpStatus(error) !== 400) {
    return null
  }

  const text = serverMessage(error)

  if (/pending .*request already exists/i.test(text)) {
    return msg('becomeWriter.alreadyPending')
  }

  if (/already has the requested role/i.test(text)) {
    return msg('becomeWriter.alreadyHasRole')
  }

  return null
}

export async function createEditorRoleRequest (evidence: string): Promise<RoleRequest> {
  const response = await axios.post<RoleRequest>(endpoint('/user/role-requests'), {
    requestedRole: EDITOR_ROLE,
    evidence
  })

  return response.data
}

export async function listMyRoleRequests (): Promise<RoleRequest[]> {
  const response = await axios.get<RoleRequest[]>(endpoint('/user/role-requests/me'))
  return readList<RoleRequest>(response)
}

export async function listPromotionRequests (status?: RoleRequestStatus): Promise<RoleRequest[]> {
  const response = await axios.get<RoleRequest[]>(endpoint('/admin/promotions'), {
    params: status ? { status } : undefined
  })

  return readList<RoleRequest>(response)
}

export async function approvePromotionRequest (requestId: string | number, reason: string): Promise<RoleRequest> {
  const response = await axios.post<RoleRequest>(endpoint(`/admin/promotions/${requestId}/approve`), {
    reason
  })

  return response.data
}

export async function rejectPromotionRequest (requestId: string | number, reason: string): Promise<RoleRequest> {
  const response = await axios.post<RoleRequest>(endpoint(`/admin/promotions/${requestId}/reject`), {
    reason
  })

  return response.data
}
