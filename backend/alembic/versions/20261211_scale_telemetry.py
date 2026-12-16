"""Normalize the telemetry timestamp used by the scale journal."""
import sqlalchemy as sa
from alembic import op

revision = '20261211_scale_telemetry'
down_revision = '20261211_camera_archive'
branch_labels = None
depends_on = None


def upgrade():
    columns = {column['name'] for column in sa.inspect(op.get_bind()).get_columns('telemetry')}
    if 'time' not in columns:
        op.alter_column('telemetry', 'timestamp', new_column_name='time')
    op.execute('CREATE INDEX IF NOT EXISTS idx_telemetry_device_time ON telemetry (device_id, time DESC)')


def downgrade():
    # SQL-initialized databases already use time and may have a hypertable on it.
    pass
