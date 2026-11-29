"""Coping activities and journal drafts: Coping Tools progress that survives sign-out and restarts.

Revision ID: 0005
Revises: 0004
Create Date: 2026-11-28 19:10:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

import app.db.types

revision: str = '0005'
down_revision: str | None = '0004'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table('coping_activities',
    sa.Column('id', sa.Integer(), autoincrement=True, nullable=False),
    sa.Column('user_id', sa.Integer(), nullable=False),
    sa.Column('tool', sa.String(length=20), nullable=False),
    sa.Column('status', sa.String(length=20), nullable=False),
    sa.Column('progress', sa.Integer(), server_default='0', nullable=False),
    sa.Column('started_at', app.db.types.UTCDateTime(), nullable=False),
    sa.Column('updated_at', app.db.types.UTCDateTime(), nullable=False),
    sa.Column('completed_at', app.db.types.UTCDateTime(), nullable=True),
    sa.CheckConstraint("status IN ('in_progress', 'completed')", name='ck_coping_activities_status'),
    sa.CheckConstraint("tool IN ('breathing', 'grounding')", name='ck_coping_activities_tool'),
    sa.ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id'),
    mysql_charset='utf8mb4',
    mysql_engine='InnoDB'
    )
    op.create_index(op.f('ix_coping_activities_completed_at'), 'coping_activities', ['completed_at'], unique=False)
    op.create_index('ix_coping_activities_user_status', 'coping_activities', ['user_id', 'status'], unique=False)

    op.create_table('journal_drafts',
    sa.Column('id', sa.Integer(), autoincrement=True, nullable=False),
    sa.Column('user_id', sa.Integer(), nullable=False),
    sa.Column('prompt', sa.String(length=300), nullable=True),
    sa.Column('content', sa.Text(), nullable=False),
    sa.Column('updated_at', app.db.types.UTCDateTime(), nullable=False),
    sa.ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id'),
    sa.UniqueConstraint('user_id'),
    mysql_charset='utf8mb4',
    mysql_engine='InnoDB'
    )
    op.create_index(op.f('ix_journal_drafts_updated_at'), 'journal_drafts', ['updated_at'], unique=False)


def downgrade() -> None:
    op.drop_index(op.f('ix_journal_drafts_updated_at'), table_name='journal_drafts')
    op.drop_table('journal_drafts')
    op.drop_index('ix_coping_activities_user_status', table_name='coping_activities')
    op.drop_index(op.f('ix_coping_activities_completed_at'), table_name='coping_activities')
    op.drop_table('coping_activities')
