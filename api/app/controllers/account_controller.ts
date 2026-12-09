import type { HttpContext } from '@adonisjs/core/http'
import hash from '@adonisjs/core/services/hash'
import logger from '@adonisjs/core/services/logger'
import db from '@adonisjs/lucid/services/db'
import AppError from '#exceptions/app_error'
import { emailTaken } from '#services/accounts'
import { queueFileDeletes } from '#services/storage/deletes'
import { deleteAccountValidator, updateAccountValidator } from '#validators/account'

export default class AccountController {
  /**
   * PATCH /account (session only): name, email and password. Changing the
   * email or password needs current_password. An account made with Google
   * (no password) sets its first one without it, and can't change its email
   * until it has one. Returns { user } like /auth/me.
   */
  async update({ auth, request }: HttpContext) {
    const user = auth.getUserOrFail()
    const input = await request.validateUsing(updateAccountValidator)

    const emailChanged = input.email !== undefined && input.email !== user.email
    if (!user.password) {
      // Made with Google: the first password needs no current one, but the
      // email (what a password login uses) only changes once there is one.
      if (emailChanged) {
        throw new AppError('password_required', 'Set a password before changing your email.', 422)
      }
    } else if (emailChanged || input.new_password !== undefined) {
      if (!input.current_password) {
        throw AppError.validation('Enter your current password to change your email or password.')
      }
      if (!(await hash.verify(user.password, input.current_password))) {
        throw new AppError('invalid_password', 'Your current password is wrong.', 422)
      }
    }
    if (emailChanged) {
      if (await emailTaken(input.email!, user.id)) {
        throw new AppError('email_taken', 'That email already has an account.', 422)
      }
      user.email = input.email!
    }
    // withAuthFinder hashes it on save.
    if (input.new_password !== undefined) user.password = input.new_password
    if (input.display_name !== undefined) user.displayName = input.display_name || null

    await user.save()
    return { user: user.serialize() }
  }

  /**
   * DELETE /account (session only) { password } or, for an account without
   * one (made with Google), { confirm: "DELETE" }. Deletes the user; the
   * database cascades to every workspace and its data, API keys, consents
   * and email records. Feedback is deleted here (its FK only unlinks it),
   * AI usage rows stay unlinked so this month's spend still counts toward
   * the global cap. Project files and feedback screenshots leave Cloudinary
   * through the worker. Ends the session; 204.
   */
  async destroy({ auth, request, response }: HttpContext) {
    const user = auth.getUserOrFail()
    const input = await request.validateUsing(deleteAccountValidator)

    if (user.password) {
      if (!input.password) throw AppError.validation('Enter your password to delete your account.')
      if (!(await hash.verify(user.password, input.password))) {
        throw new AppError('invalid_password', 'That password is wrong.', 422)
      }
    } else if (input.confirm !== 'DELETE') {
      throw AppError.validation('Type DELETE to confirm.')
    }

    const files = await db.transaction(async (trx) => {
      const projectFiles = await trx
        .from('project_files')
        .join('projects', 'projects.id', 'project_files.project_id')
        .join('workspaces', 'workspaces.id', 'projects.workspace_id')
        .where('workspaces.user_id', user.id)
        .select(
          'project_files.cloudinary_public_id as cloudinaryPublicId',
          'project_files.resource_type as resourceType'
        )
      const screenshots = await trx
        .from('feedback')
        .where('user_id', user.id)
        .whereNotNull('screenshot_public_id')
        .select('screenshot_public_id as cloudinaryPublicId')

      await trx.from('feedback').where('user_id', user.id).delete()
      await trx.from('users').where('id', user.id).delete()

      return [
        ...(projectFiles as { cloudinaryPublicId: string; resourceType: string }[]),
        ...(screenshots as { cloudinaryPublicId: string }[]).map((s) => ({
          cloudinaryPublicId: s.cloudinaryPublicId,
          resourceType: 'image',
        })),
      ]
    })

    try {
      await auth.use('web').logout()
    } catch (error) {
      logger.warn({ err: error, userId: user.id }, 'logout after account deletion failed')
    }
    await queueFileDeletes(files)
    logger.info({ userId: user.id, files: files.length }, 'account deleted')
    return response.noContent()
  }
}
