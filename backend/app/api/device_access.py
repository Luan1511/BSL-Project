from uuid import UUID
from fastapi import Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from app.api.dependencies import get_current_user
from app.database import get_session
from app.models.device import Device
from app.models.user import User
from app.models.rearing import DeviceAccess

async def active_account(session, user):
    try:
        account_id = UUID(str(user.get('sub')))
    except ValueError:
        raise HTTPException(401, 'Tài khoản không hợp lệ') from None
    account = await session.get(User, account_id)
    if not account or not account.is_active:
        raise HTTPException(401, 'Tài khoản không hoạt động')
    return account


async def check_access(session, user, device_id, write=False):
    account = await active_account(session, user)
    if not await session.get(Device, device_id):
        raise HTTPException(404, 'Không tìm thấy thùng')
    if account.role == 'admin':
        return 'admin'
    access = await session.get(DeviceAccess, (device_id, account.id))
    if not access or (write and access.permission != 'operate'):
        raise HTTPException(403, 'Bạn chưa được gán quyền trên thùng này')
    return access.permission

async def can_view(device_id: UUID, user=Depends(get_current_user), session: AsyncSession=Depends(get_session)):
    await check_access(session, user, device_id)
    return user

async def can_operate(device_id: UUID, user=Depends(get_current_user), session: AsyncSession=Depends(get_session)):
    await check_access(session, user, device_id, write=True)
    return user
