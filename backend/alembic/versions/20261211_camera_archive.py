"""Keep the original upload key separately from the archived camera image."""
from alembic import op
import sqlalchemy as sa

revision = '20261211_camera_archive'
down_revision = '20261211_daily_rearing'
branch_labels = None
depends_on = None


def upgrade():
    op.add_column('images', sa.Column('camera_source_key', sa.String(500)))


def downgrade():
    op.drop_column('images', 'camera_source_key')
