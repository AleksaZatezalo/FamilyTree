import { initials } from '@familytree/shared';
import type { FamilyMember } from '@familytree/shared';
import { GENDER_COLORS } from '../../lib/palette';

const sizes = { sm: 'size-8 text-xs', lg: 'size-14 text-lg' } as const;

export function MemberAvatar({
  member,
  size = 'sm',
}: {
  member: Pick<FamilyMember, 'firstName' | 'lastName' | 'gender' | 'isPlaceholder'>;
  size?: keyof typeof sizes;
}) {
  const colors = GENDER_COLORS[member.gender];
  return (
    <span
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center rounded-full font-semibold ${sizes[size]}`}
      style={{ backgroundColor: colors.tint, color: colors.text }}
    >
      {member.isPlaceholder ? '?' : initials(member)}
    </span>
  );
}
