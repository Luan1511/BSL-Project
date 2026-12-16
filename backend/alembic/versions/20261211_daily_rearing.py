"""Number batches and reserve one new camera image per device and local date."""
import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = '20261211_daily_rearing'
down_revision = '20261211_image_predictions'
branch_labels = None
depends_on = None


def upgrade():
    # Earlier migrations create the rearing tables from ORM metadata on a fresh DB.
    bind = op.get_bind()
    existing = {column['name'] for column in sa.inspect(bind).get_columns('rearing_batches')}
    for name, kind in [('batch_number', sa.Integer()), ('initial_larvae_kg', sa.Float()),
                       ('scale_profile', postgresql.JSONB()), ('archived_scale', postgresql.JSONB())]:
        if name not in existing:
            op.add_column('rearing_batches', sa.Column(name, kind))
    if 'batch_number' not in existing:
        op.execute('''WITH numbered AS (SELECT id, row_number() OVER
            (PARTITION BY device_id ORDER BY loaded_at, id) AS n FROM rearing_batches)
            UPDATE rearing_batches SET batch_number = numbered.n FROM numbered WHERE rearing_batches.id = numbered.id''')
        op.alter_column('rearing_batches', 'batch_number', nullable=False)
        op.create_unique_constraint('uq_rearing_device_number', 'rearing_batches', ['device_id', 'batch_number'])
    op.create_table('device_scale_profiles',
        sa.Column('device_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('devices.id'), primary_key=True),
        sa.Column('definition', postgresql.JSONB(), nullable=False))
    op.add_column('images', sa.Column('camera_day', sa.Date()))
    op.add_column('images', sa.Column('camera_digest', sa.String(64)))
    op.create_unique_constraint('uq_camera_device_day', 'images', ['device_id', 'camera_day'])
    # Preserve older images. The oldest record already received for a day occupies that day's slot.
    op.execute('''WITH first_images AS (
        SELECT DISTINCT ON (device_id, day) id, day FROM (
            SELECT id, device_id, created_at, ((CASE WHEN timestamp_source IN ('device', 'user')
                THEN coalesce(captured_at, created_at) ELSE created_at END) AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS day
            FROM images WHERE device_id IS NOT NULL AND created_at IS NOT NULL
        ) AS photos ORDER BY device_id, day, created_at, id
    ) UPDATE images SET camera_day = first_images.day FROM first_images WHERE images.id = first_images.id''')


def downgrade():
    op.drop_constraint('uq_camera_device_day', 'images', type_='unique')
    op.drop_column('images', 'camera_digest')
    op.drop_column('images', 'camera_day')
    op.drop_table('device_scale_profiles')
    op.drop_constraint('uq_rearing_device_number', 'rearing_batches', type_='unique')
    for name in ('archived_scale', 'scale_profile', 'initial_larvae_kg', 'batch_number'):
        op.drop_column('rearing_batches', name)
