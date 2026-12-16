"""Add rearing data without rewriting existing farm records."""
from alembic import op
import sqlalchemy as sa
from app.models.rearing import LifecycleProfile, DeviceAccess, RearingBatch, BatchObservation, InferenceJob, HarvestEvent
from app.services.harvest_forecast import PROFILE, PROFILE_VERSION
from sqlalchemy.dialects.postgresql import insert

revision = '20261211_rearing'
down_revision = '20260725_initial'
branch_labels = None
depends_on = None

def upgrade():
    bind = op.get_bind()
    cols = {c['name'] for c in sa.inspect(bind).get_columns('images')}
    if 'captured_at' not in cols:
        op.add_column('images', sa.Column('captured_at', sa.DateTime(timezone=True), nullable=True))
    if 'timestamp_source' not in cols:
        op.add_column('images', sa.Column('timestamp_source', sa.String(30), nullable=False, server_default='received'))
    if 'capture_event_id' not in cols:
        op.add_column('images', sa.Column('capture_event_id', sa.String(100), nullable=True))
    # Old images retain unknown capture time; arrival time must not masquerade as device time.
    for model in (LifecycleProfile, DeviceAccess, RearingBatch, BatchObservation, InferenceJob, HarvestEvent):
        model.__table__.create(bind, checkfirst=True)
    op.execute('CREATE EXTENSION IF NOT EXISTS btree_gist')
    op.execute("""ALTER TABLE rearing_batches ADD CONSTRAINT rearing_no_overlap
        EXCLUDE USING gist (device_id WITH =, tstzrange(loaded_at, ended_at, '[)') WITH &&)""")
    bind.execute(insert(LifecycleProfile).values(version=PROFILE_VERSION, definition=PROFILE).on_conflict_do_nothing())

def downgrade():
    for model in (HarvestEvent, InferenceJob, BatchObservation, RearingBatch, DeviceAccess, LifecycleProfile):
        model.__table__.drop(op.get_bind())
    for column in ('capture_event_id', 'timestamp_source', 'captured_at'):
        op.drop_column('images', column)
