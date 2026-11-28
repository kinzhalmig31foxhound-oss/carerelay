import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  createInvite,
  deleteCircle,
  leaveCircle,
  listLocalInvites,
  removeMember,
  revokeInvite,
  type LocalInvite,
} from '../../../data';
import type { DataCtx } from '../../../data/ctx';
import { DataError, MESSAGES } from '../../../data/errors';
import type { Member, Membership } from '../../../model';
import { strings } from '../../../strings';
import { fakeCircleSession, TEST_UID, testCircle, testMe } from '../../../test/fakeSession';
import { renderRoute } from '../../../test/renderRoute';
import { at, makeMember } from '../../components/test/fixtures';
import { expectNoAxeViolations } from '../../components/test/axe';

vi.mock('../../../data', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../data')>()),
  createInvite: vi.fn(),
  listLocalInvites: vi.fn(),
  revokeInvite: vi.fn(),
  removeMember: vi.fn(),
  leaveCircle: vi.fn(),
  deleteCircle: vi.fn(),
}));

vi.mock('../../../ai/ondevice', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../ai/ondevice')>()),
  getOnDeviceStatus: vi.fn(() => Promise.resolve({ state: 'unavailable' as const })),
  subscribeOnDevice: vi.fn(() => () => undefined),
}));

const m = strings.app.more;
const ctx = { uid: TEST_UID, db: {} } as unknown as DataCtx;

const leo = makeMember({
  uid: 'uid-leo',
  displayName: 'Leo',
  joinedAt: new Date(2026, 10, 26, 10),
});
const leoCopy = makeMember({
  uid: 'uid-leo-2',
  displayName: 'LEO ',
  joinedAt: new Date(2026, 10, 27, 9),
});

const CODE = 'ABCDEFGHJK';
const OTHER = 'MNPQRSTUVW';

function membership(i: number): Membership {
  return { circleId: `c${i}`, name: `Circle ${i}`, role: 'member' };
}

function ownerSession(members: Member[] = [testMe, leo], extra = {}) {
  return fakeCircleSession({ ctx, members, ...extra });
}

function memberSession(extra = {}) {
  const me: Member = { ...testMe, role: 'member' };
  const owner = makeMember({ uid: 'uid-owner', role: 'owner', displayName: 'Alice' });
  return fakeCircleSession({
    ctx,
    me,
    isOwner: false,
    members: [owner, me],
    memberships: [{ circleId: testCircle.id, name: testCircle.name, role: 'member' }],
    ...extra,
  });
}

async function openMore(session = ownerSession()) {
  const view = await renderRoute('/more', { session });
  await screen.findByRole('heading', { level: 1, name: strings.screens.more.title });
  return view;
}

function circleRegion() {
  return screen.getByRole('region', { name: m.sections.circle });
}

beforeEach(() => {
  vi.mocked(listLocalInvites).mockReturnValue([]);
  vi.mocked(removeMember).mockResolvedValue(MESSAGES.invitesCancelled);
  vi.mocked(revokeInvite).mockResolvedValue(undefined);
  vi.mocked(leaveCircle).mockResolvedValue(undefined);
  vi.mocked(deleteCircle).mockResolvedValue(undefined);
  vi.mocked(createInvite).mockResolvedValue({
    code: CODE,
    circleId: testCircle.id,
    circleName: testCircle.name,
    expiresAt: new Date(2026, 11, 5, 14, 29),
  });
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('More > Circle: members (F4, contract 7a)', () => {
  it('lists members with the Owner badge from the role, "You", and the circle details', async () => {
    await openMore();
    const region = circleRegion();
    expect(within(region).getByText(testCircle.name)).toBeInTheDocument();
    expect(within(region).getByText(testCircle.recipientAlias)).toBeInTheDocument();
    const list = within(region).getByRole('list', { name: m.circle.membersHeading });
    const rows = within(list).getAllByRole('listitem');
    expect(rows).toHaveLength(2);
    const [mine, theirs] = rows;
    if (!mine || !theirs) throw new Error('rows missing');
    expect(within(mine).getByText('Maya')).toBeInTheDocument();
    expect(within(mine).getByText(strings.components.entry.owner)).toBeInTheDocument();
    expect(within(mine).getByText(m.circle.you)).toBeInTheDocument();
    expect(within(theirs).getByText('Leo')).toBeInTheDocument();
    expect(within(theirs).queryByText(strings.components.entry.owner)).not.toBeInTheDocument();
    // No collisions: no join-date suffix, no warning.
    expect(screen.queryByText(/joined/)).not.toBeInTheDocument();
    expect(screen.queryByText(m.circle.sameNameWarning('Leo'))).not.toBeInTheDocument();
  });

  it('adds the join date to colliding names and warns the owner about the newcomer', async () => {
    await openMore(ownerSession([testMe, leo, leoCopy]));
    expect(screen.getByText('(joined 26 Nov)')).toBeInTheDocument();
    expect(screen.getByText('(joined 27 Nov)')).toBeInTheDocument();
    expect(screen.getByText(m.circle.sameNameWarning('Leo'))).toBeInTheDocument();
    expect(screen.getByText(m.circle.sameNameTag)).toBeInTheDocument();
    // Avatars differ by uid even though the names collide.
    const avatars = document.querySelectorAll('[data-avatar-uid]');
    expect([...avatars].map((a) => a.getAttribute('data-avatar-uid'))).toEqual([
      TEST_UID,
      'uid-leo',
      'uid-leo-2',
    ]);
  });

  it('does not show the same-name warning to non-owners', async () => {
    const me: Member = { ...testMe, role: 'member', displayName: 'Alice' };
    const owner = makeMember({ uid: 'uid-owner', role: 'owner', displayName: 'Alice' });
    await openMore(memberSession({ me, members: [owner, me] }));
    expect(screen.getAllByText(/\(joined /)).toHaveLength(2);
    expect(screen.queryByText(m.circle.sameNameWarning('Alice'))).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Remove/ })).not.toBeInTheDocument();
  });

  it('Remove asks first, then calls removeMember and shows its message', async () => {
    const user = userEvent.setup();
    await openMore();
    expect(screen.queryByRole('button', { name: 'Remove Maya' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Remove Leo' }));
    const dialog = screen.getByRole('alertdialog', { name: m.circle.removeTitle('Leo') });
    expect(removeMember).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole('button', { name: m.circle.removeYes }));
    expect(removeMember).toHaveBeenCalledWith(ctx, testCircle.id, 'uid-leo');
    expect(
      await screen.findByText(`${m.remove.done} ${MESSAGES.invitesCancelled}`),
    ).toBeInTheDocument();
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('Remove from the same-name warning targets the newcomer; errors stay in the sheet', async () => {
    vi.mocked(removeMember).mockRejectedValueOnce(new DataError('offline', MESSAGES.offline));
    const user = userEvent.setup();
    await openMore(ownerSession([testMe, leo, leoCopy]));
    // The banner action and the member row both offer it; the banner comes first.
    const buttons = screen.getAllByRole('button', { name: 'Remove LEO (joined 27 Nov)' });
    expect(buttons).toHaveLength(2);
    await user.click(at(buttons, 0));
    const dialog = screen.getByRole('alertdialog', {
      name: m.circle.removeTitle('LEO (joined 27 Nov)'),
    });
    await user.click(within(dialog).getByRole('button', { name: m.circle.removeYes }));
    expect(removeMember).toHaveBeenCalledWith(ctx, testCircle.id, 'uid-leo-2');
    expect(await within(dialog).findByText(MESSAGES.offline)).toBeInTheDocument();
  });
});

describe('More > Circle: invite (F4, contract 3)', () => {
  let clipboard: { writeText: ReturnType<typeof vi.fn> };

  function stubClipboard() {
    clipboard = { writeText: vi.fn(() => Promise.resolve()) };
    Object.defineProperty(navigator, 'clipboard', { value: clipboard, configurable: true });
  }

  afterEach(() => {
    Reflect.deleteProperty(navigator, 'share');
  });

  it('creates a code and shows it large, grouped, spelled for screen readers, with expiry', async () => {
    const user = userEvent.setup();
    await openMore();
    await user.click(screen.getByRole('button', { name: m.invite.create }));
    expect(createInvite).toHaveBeenCalledWith(ctx, testCircle.id);
    const card = await screen.findByRole('group', { name: m.invite.newCodeHeading });
    expect(within(card).getByText('ABCDE FGHJK')).toHaveAttribute('aria-hidden', 'true');
    expect(within(card).getByText('Invite code: A B C D E, F G H J K')).toHaveClass('sr-only');
    expect(within(card).getByText('Works until Sat 5 Dec, 14:29')).toBeInTheDocument();
  });

  it('Copy code writes the code and confirms politely', async () => {
    const user = userEvent.setup();
    stubClipboard();
    await openMore();
    await user.click(screen.getByRole('button', { name: m.invite.create }));
    await user.click(await screen.findByRole('button', { name: m.invite.copyCode }));
    expect(clipboard.writeText).toHaveBeenCalledWith(CODE);
    expect(await screen.findByText(m.invite.copied)).toHaveAttribute('role', 'status');
  });

  it('Share link uses the share sheet when available', async () => {
    const user = userEvent.setup();
    const share = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, 'share', { value: share, configurable: true });
    await openMore();
    await user.click(screen.getByRole('button', { name: m.invite.create }));
    await user.click(await screen.findByRole('button', { name: m.invite.shareLink }));
    expect(share).toHaveBeenCalledWith({
      title: m.invite.shareTitle,
      text: m.invite.shareText(CODE),
      url: `${window.location.origin}/join/${CODE}`,
    });
  });

  it('Share link copies the link when there is no share sheet', async () => {
    const user = userEvent.setup();
    stubClipboard();
    await openMore();
    await user.click(screen.getByRole('button', { name: m.invite.create }));
    await user.click(await screen.findByRole('button', { name: m.invite.shareLink }));
    expect(clipboard.writeText).toHaveBeenCalledWith(`${window.location.origin}/join/${CODE}`);
    expect(await screen.findByText(m.invite.linkCopied)).toBeInTheDocument();
  });

  it('Revoke asks first, then calls revokeInvite and hides the code', async () => {
    const user = userEvent.setup();
    await openMore();
    await user.click(screen.getByRole('button', { name: m.invite.create }));
    await user.click(await screen.findByRole('button', { name: m.invite.revoke }));
    const dialog = screen.getByRole('alertdialog', { name: m.invite.revokeTitle });
    expect(within(dialog).getByText(m.invite.revokeBody('ABCDE FGHJK'))).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: m.invite.revokeYes }));
    expect(revokeInvite).toHaveBeenCalledWith(ctx, CODE);
    expect(await screen.findByText(m.invite.revoked)).toBeInTheDocument();
    expect(screen.queryByText('ABCDE FGHJK')).not.toBeInTheDocument();
  });

  it("lists this device's other active codes with Copy and Revoke", async () => {
    const local: LocalInvite = {
      code: OTHER,
      circleId: testCircle.id,
      expiresAt: new Date(2026, 11, 3, 8, 5).getTime(),
      uid: TEST_UID,
    };
    vi.mocked(listLocalInvites).mockReturnValue([local]);
    const user = userEvent.setup();
    await openMore();
    expect(listLocalInvites).toHaveBeenCalledWith(ctx, testCircle.id);
    expect(screen.getByText('MNPQR STUVW')).toBeInTheDocument();
    expect(screen.getByText('Works until Thu 3 Dec, 08:05')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Revoke code M N P Q R, S T U V W' }));
    await user.click(screen.getByRole('button', { name: m.invite.revokeYes }));
    expect(revokeInvite).toHaveBeenCalledWith(ctx, OTHER);
  });

  it('removing a member hides codes shown earlier (they were all cancelled)', async () => {
    const user = userEvent.setup();
    await openMore();
    await user.click(screen.getByRole('button', { name: m.invite.create }));
    expect(await screen.findByText('ABCDE FGHJK')).toBeInTheDocument();
    const reads = vi.mocked(listLocalInvites).mock.calls.length;
    await user.click(screen.getByRole('button', { name: 'Remove Leo' }));
    await user.click(screen.getByRole('button', { name: m.circle.removeYes }));
    expect(await screen.findByText(new RegExp(m.remove.done))).toBeInTheDocument();
    expect(screen.queryByText('ABCDE FGHJK')).not.toBeInTheDocument();
    expect(vi.mocked(listLocalInvites).mock.calls.length).toBeGreaterThan(reads);
  });

  it('shows the data error when a code cannot be created', async () => {
    vi.mocked(createInvite).mockRejectedValueOnce(new DataError('offline', MESSAGES.offline));
    const user = userEvent.setup();
    await openMore();
    await user.click(screen.getByRole('button', { name: m.invite.create }));
    expect(await screen.findByText(MESSAGES.offline)).toBeInTheDocument();
  });

  it('is hidden in the demo circle, with an explanation', async () => {
    await openMore(
      ownerSession([testMe], { circle: { ...testCircle, demo: true, name: 'Demo circle' } }),
    );
    expect(screen.queryByRole('button', { name: m.invite.create })).not.toBeInTheDocument();
    expect(screen.getByText(m.invite.demoHidden)).toBeInTheDocument();
    expect(screen.getByText(m.circle.demoNote)).toBeInTheDocument();
  });

  it('is hidden for members who are not the owner', async () => {
    await openMore(memberSession());
    expect(screen.queryByRole('button', { name: m.invite.create })).not.toBeInTheDocument();
    expect(screen.getByText(m.invite.memberHidden)).toBeInTheDocument();
  });
});

describe('More > Circle: join, leave, delete (contract 6, 9)', () => {
  it('links to /join and shows the circle count', async () => {
    await openMore();
    expect(screen.getByRole('link', { name: m.join.action })).toHaveAttribute('href', '/join');
    expect(screen.getByText(new RegExp(m.circle.circleCount(1, 5)))).toBeInTheDocument();
  });

  it('respects the 5-circle limit', async () => {
    await openMore(ownerSession(undefined, { memberships: [1, 2, 3, 4, 5].map(membership) }));
    expect(screen.queryByRole('link', { name: m.join.action })).not.toBeInTheDocument();
    expect(screen.getByText(MESSAGES.circleLimit)).toBeInTheDocument();
  });

  it('a member can leave after confirming; the session moves off the circle', async () => {
    const selectCircle = vi.fn();
    const user = userEvent.setup();
    await openMore(memberSession({ selectCircle }));
    expect(screen.queryByRole('button', { name: m.deleteCircle.action })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: m.leave.action }));
    const dialog = screen.getByRole('alertdialog', { name: m.leave.title(testCircle.name) });
    await user.click(within(dialog).getByRole('button', { name: m.leave.yes }));
    expect(leaveCircle).toHaveBeenCalledWith(ctx, testCircle.id);
    await waitFor(() => {
      expect(selectCircle).toHaveBeenCalledWith(null);
    });
    expect(await screen.findByText(m.leave.done(testCircle.name))).toBeInTheDocument();
  });

  it('the owner cannot leave; delete needs the typed circle name', async () => {
    const selectCircle = vi.fn();
    const user = userEvent.setup();
    await openMore(ownerSession(undefined, { selectCircle }));
    expect(screen.queryByRole('button', { name: m.leave.action })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: m.deleteCircle.action }));
    const dialog = screen.getByRole('alertdialog', { name: m.deleteCircle.title(testCircle.name) });
    expect(within(dialog).getByText(m.deleteCircle.warning)).toBeInTheDocument();
    const confirm = within(dialog).getByRole('button', { name: m.deleteCircle.yes });
    expect(confirm).toBeDisabled();

    const field = within(dialog).getByLabelText(m.deleteCircle.typeLabel(testCircle.name));
    await user.type(field, "Dad's cart");
    expect(confirm).toBeDisabled();
    expect(within(dialog).getByText(m.deleteCircle.typeMismatch)).toBeInTheDocument();
    fireEvent.click(confirm);
    expect(deleteCircle).not.toHaveBeenCalled();

    await user.clear(field);
    await user.type(field, ` ${testCircle.name} `);
    expect(confirm).toBeEnabled();
    await user.click(confirm);
    expect(deleteCircle).toHaveBeenCalledWith(ctx, testCircle.id);
    await waitFor(() => {
      expect(selectCircle).toHaveBeenCalledWith(null);
    });
    expect(await screen.findByText(m.deleteCircle.done(testCircle.name))).toBeInTheDocument();
  });

  it('delete failures are shown and the circle stays selected', async () => {
    vi.mocked(deleteCircle).mockRejectedValueOnce(new DataError('offline', MESSAGES.offline));
    const selectCircle = vi.fn();
    const user = userEvent.setup();
    await openMore(ownerSession(undefined, { selectCircle }));
    await user.click(screen.getByRole('button', { name: m.deleteCircle.action }));
    const dialog = screen.getByRole('alertdialog');
    await user.type(within(dialog).getByRole('textbox'), testCircle.name);
    await user.click(within(dialog).getByRole('button', { name: m.deleteCircle.yes }));
    expect(await within(dialog).findByText(MESSAGES.offline)).toBeInTheDocument();
    expect(selectCircle).not.toHaveBeenCalled();
  });

  it('the demo circle can be deleted without typing its name', async () => {
    const user = userEvent.setup();
    await openMore(
      ownerSession([testMe], { circle: { ...testCircle, demo: true, name: 'Demo circle' } }),
    );
    await user.click(screen.getByRole('button', { name: m.deleteCircle.action }));
    const dialog = screen.getByRole('alertdialog');
    expect(within(dialog).queryByRole('textbox')).not.toBeInTheDocument();
    expect(within(dialog).getByText(m.deleteCircle.demoWarning)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: m.deleteCircle.demoYes }));
    expect(deleteCircle).toHaveBeenCalledWith(ctx, testCircle.id);
  });

  it('without a circle it offers to create or join one', async () => {
    await openMore(fakeCircleSession({ ctx, circle: null, members: [], me: undefined }));
    expect(screen.getByText(m.circle.none)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: m.circle.noneAction })).toHaveAttribute(
      'href',
      '/onboarding',
    );
  });

  it('has no axe violations, including with a confirm sheet open', async () => {
    const user = userEvent.setup();
    await openMore(ownerSession([testMe, leo, leoCopy]));
    await user.click(screen.getByRole('button', { name: m.invite.create }));
    await screen.findByRole('group', { name: m.invite.newCodeHeading });
    await expectNoAxeViolations();
    await user.click(screen.getByRole('button', { name: m.deleteCircle.action }));
    await expectNoAxeViolations();
  });
});
